/**
 * Cenários de aceite da API do questionário (CT07–CT12, CT15).
 * Precisa de um PostgreSQL acessível em DATABASE_URL (ex.: docker compose up postgres).
 */
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';

describe('Avaliações (e2e)', () => {
  let app: INestApplication;
  const originalJwtSecret = process.env.JWT_SECRET;

  const register = async (prefix: string) => {
    const res = await request(app.getHttpServer())
      .post('/users/register')
      .send({ name: prefix, email: `${prefix}.${Date.now()}@example.com`, password: 'super-secret' })
      .expect(201);
    return res.body.accessToken as string;
  };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  });

  it('401 sem token (RN01)', () => request(app.getHttpServer()).post('/avaliacoes').expect(401));

  it('fluxo completo: retomar, 422, substituir, finalizar, 409, histórico e exclusão', async () => {
    const token = await register('fluxo');
    const server = app.getHttpServer();

    const opcoes = (await request(server).get('/questionario/opcoes').set(auth(token)).expect(200)).body;
    expect(opcoes).toHaveLength(5);
    expect(opcoes[0]).not.toHaveProperty('valor');

    const criada = (await request(server).post('/avaliacoes').set(auth(token)).expect(201)).body;
    expect(criada.total).toBe(30);
    // CT15: sem área nem peso
    expect(Object.keys(criada.perguntas[0]).sort()).toEqual(['enunciado', 'id', 'opcaoId', 'ordem']);

    // CT10 / CT09: retoma a mesma avaliação, mesma ordem
    const retomada = (await request(server).post('/avaliacoes').set(auth(token)).expect(200)).body;
    expect(retomada.id).toBe(criada.id);
    expect(retomada.perguntas.map((p: { id: number }) => p.id)).toEqual(
      criada.perguntas.map((p: { id: number }) => p.id),
    );

    const ids: number[] = criada.perguntas.map((p: { id: number }) => p.id);
    const sempre = opcoes[4].id;

    await request(server)
      .put(`/avaliacoes/${criada.id}/respostas`)
      .set(auth(token))
      .send({ respostas: ids.slice(0, 29).map((perguntaId) => ({ perguntaId, opcaoId: opcoes[0].id })) })
      .expect(200);

    // CT08: responder de novo substitui
    const salvo = (
      await request(server)
        .put(`/avaliacoes/${criada.id}/respostas`)
        .set(auth(token))
        .send({ respostas: [{ perguntaId: ids[0], opcaoId: sempre }] })
        .expect(200)
    ).body;
    expect(salvo.respondidas).toBe(29);

    // CT07: 29 de 30
    const faltando = await request(server).post(`/avaliacoes/${criada.id}/finalizar`).set(auth(token)).expect(422);
    expect(faltando.body.faltam).toBe(1);

    // 400: pergunta fora da avaliação
    await request(server)
      .put(`/avaliacoes/${criada.id}/respostas`)
      .set(auth(token))
      .send({ respostas: [{ perguntaId: 999999, opcaoId: sempre }] })
      .expect(400);

    await request(server)
      .put(`/avaliacoes/${criada.id}/respostas`)
      .set(auth(token))
      .send({ respostas: [{ perguntaId: ids[29], opcaoId: opcoes[0].id }] })
      .expect(200);

    const resultado = (await request(server).post(`/avaliacoes/${criada.id}/finalizar`).set(auth(token)).expect(200)).body;
    expect(resultado.ranking).toHaveLength(6);
    expect(resultado.ranking[0].principal).toBe(true);

    // CT11: responder avaliação concluída
    await request(server)
      .put(`/avaliacoes/${criada.id}/respostas`)
      .set(auth(token))
      .send({ respostas: [{ perguntaId: ids[0], opcaoId: sempre }] })
      .expect(409);

    const historico = (await request(server).get('/avaliacoes').set(auth(token)).expect(200)).body;
    expect(historico.map((h: { id: string }) => h.id)).toContain(criada.id);

    // CT12: outro usuário recebe 404
    const outro = await register('outro');
    await request(server).get(`/avaliacoes/${criada.id}`).set(auth(outro)).expect(404);
    await request(server).delete(`/avaliacoes/${criada.id}`).set(auth(outro)).expect(404);

    await request(server).delete(`/avaliacoes/${criada.id}`).set(auth(token)).expect(204);
    await request(server).get(`/avaliacoes/${criada.id}/resultado`).set(auth(token)).expect(404);
  });
});
