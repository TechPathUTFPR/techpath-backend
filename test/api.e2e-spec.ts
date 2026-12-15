import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module.js';

/**
 * Fluxo principal da API. Precisa de um Postgres acessível via DATABASE_URL
 * (ex.: `docker-compose up postgres` + `npm run db:setup`).
 */
describe('API TechPath (e2e)', () => {
  let app: INestApplication<App>;
  let http: ReturnType<typeof request>;

  const sufixo = Date.now();
  const adminEmail = `admin-${sufixo}@example.com`;
  const adminSenha = 'admin-test-password';
  const usuarioEmail = `usuario-${sufixo}@example.com`;
  const outroEmail = `outro-${sufixo}@example.com`;
  const editorEmail = `editor-${sufixo}@example.com`;
  const editorSenha = 'editor-test-password';

  let adminToken: string;
  let usuarioToken: string;
  let outroToken: string;
  let editorToken: string;
  let avaliacaoId: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    process.env.ADMIN_EMAIL = adminEmail;
    process.env.ADMIN_PASSWORD = adminSenha;
    process.env.EDITOR_EMAIL = editorEmail;
    process.env.EDITOR_PASSWORD = editorSenha;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  describe('autenticação', () => {
    it('GET /areas sem token retorna 401', async () => {
      await http.get('/areas').expect(401);
    });

    it('GET /areas com token inválido retorna 401', async () => {
      await http.get('/areas').set(auth('token-invalido')).expect(401);
    });

    it('login do ADMIN criado pelo seed retorna token', async () => {
      const res = await http
        .post('/auth/login')
        .send({ email: adminEmail, senha: adminSenha })
        .expect(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.usuario.perfil).toBe('ADMIN');
      expect(res.body.usuario).not.toHaveProperty('senhaHash');
      adminToken = res.body.accessToken;
    });

    it('login do EDITOR criado pelo seed retorna token', async () => {
      const res = await http
        .post('/auth/login')
        .send({ email: editorEmail, senha: editorSenha })
        .expect(200);
      expect(res.body.usuario.perfil).toBe('EDITOR');
      editorToken = res.body.accessToken;
    });

    it('cadastro cria USUARIO e devolve token', async () => {
      const res = await http
        .post('/auth/register')
        .send({ nome: 'Maria', email: usuarioEmail, senha: 'senha123' })
        .expect(201);
      expect(res.body.usuario.perfil).toBe('USUARIO');
      usuarioToken = res.body.accessToken;
    });

    it('cadastro não permite escolher o perfil', async () => {
      const res = await http
        .post('/auth/register')
        .send({
          nome: 'Outro',
          email: outroEmail,
          senha: 'senha123',
          perfil: 'ADMIN',
        })
        .expect(201);
      expect(res.body.usuario.perfil).toBe('USUARIO');
      outroToken = res.body.accessToken;
    });

    it('e-mail duplicado retorna 409', async () => {
      await http
        .post('/auth/register')
        .send({ nome: 'Maria', email: usuarioEmail, senha: 'senha123' })
        .expect(409);
    });

    it('corpo inválido retorna 400', async () => {
      await http.post('/auth/register').send({ email: 'x' }).expect(400);
    });

    it('senha errada retorna 401', async () => {
      await http
        .post('/auth/login')
        .send({ email: usuarioEmail, senha: 'errada123' })
        .expect(401);
    });

    it('GET /auth/me retorna o dono do token', async () => {
      const res = await http
        .get('/auth/me')
        .set(auth(usuarioToken))
        .expect(200);
      expect(res.body.email).toBe(usuarioEmail);
    });
  });

  describe('controle de acesso por perfil', () => {
    it('USUARIO não lista usuários (403)', async () => {
      await http.get('/usuarios').set(auth(usuarioToken)).expect(403);
    });

    it('USUARIO não cria área (403)', async () => {
      await http
        .post('/areas')
        .set(auth(usuarioToken))
        .send({ nome: 'Hack' })
        .expect(403);
    });

    it('ADMIN lista usuários paginados', async () => {
      const res = await http
        .get('/usuarios?limit=5')
        .set(auth(adminToken))
        .expect(200);
      expect(res.body.meta.limit).toBe(5);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    it('USUARIO não altera o próprio perfil (403)', async () => {
      const me = await http.get('/auth/me').set(auth(usuarioToken));
      await http
        .patch(`/usuarios/${me.body.id}`)
        .set(auth(usuarioToken))
        .send({ perfil: 'ADMIN' })
        .expect(403);
    });
  });

  describe('CRUD de áreas (ADMIN)', () => {
    let areaId: string;

    it('cria, lê, atualiza e remove', async () => {
      const criada = await http
        .post('/areas')
        .set(auth(adminToken))
        .send({ nome: `Área ${sufixo}`, descricao: 'teste' })
        .expect(201);
      areaId = criada.body.id;

      await http.get(`/areas/${areaId}`).set(auth(usuarioToken)).expect(200);

      const atualizada = await http
        .patch(`/areas/${areaId}`)
        .set(auth(adminToken))
        .send({ descricao: 'nova' })
        .expect(200);
      expect(atualizada.body.descricao).toBe('nova');

      await http.delete(`/areas/${areaId}`).set(auth(adminToken)).expect(204);
      await http.get(`/areas/${areaId}`).set(auth(adminToken)).expect(404);
    });

    it('UUID inválido retorna 400', async () => {
      await http.get('/areas/nao-e-uuid').set(auth(adminToken)).expect(400);
    });
  });

  describe('fluxo da avaliação (questionário v1)', () => {
    let questionario: {
      total: number;
      perguntas: { id: string; alternativas: { id: string; valor: number }[] }[];
    };

    it('USUARIO lê o questionário: 30 perguntas, 5 alternativas, sem área/peso', async () => {
      const res = await http
        .get('/avaliacoes/questionario')
        .set(auth(usuarioToken))
        .expect(200);
      questionario = res.body;
      expect(questionario.total).toBe(30);
      expect(questionario.perguntas).toHaveLength(30);
      expect(questionario.perguntas[0].alternativas.map((a) => a.valor)).toEqual([
        0, 1, 2, 3, 4,
      ]);
      expect(JSON.stringify(res.body)).not.toMatch(/areaId|"peso"|"codigo"/);
    });

    it('EDITOR não acessa o questionário (403)', async () => {
      await http
        .get('/avaliacoes/questionario')
        .set(auth(editorToken))
        .expect(403);
    });

    it('USUARIO inicia a avaliação', async () => {
      const res = await http
        .post('/avaliacoes')
        .set(auth(usuarioToken))
        .send({})
        .expect(201);
      avaliacaoId = res.body.id;
    });

    it('resultado com respostas faltando retorna 409', async () => {
      await http
        .post(`/avaliacoes/${avaliacaoId}/resultados`)
        .set(auth(usuarioToken))
        .expect(409);
    });

    it('salva as 30 respostas em lote (PUT)', async () => {
      // As perguntas vêm intercaladas por área; marca "sempre" (4) nas posições
      // 1, 7, 13... (todas da 1ª área = DEV) e "nunca" (0) nas demais.
      const respostas = questionario.perguntas.map((p, i) => ({
        perguntaId: p.id,
        alternativaId: p.alternativas.find((a) => a.valor === (i % 6 === 0 ? 4 : 0))!.id,
      }));
      await http
        .put(`/avaliacoes/${avaliacaoId}/respostas`)
        .set(auth(usuarioToken))
        .send({ respostas })
        .expect(200);
    });

    it('responder a mesma pergunta duas vezes (POST) retorna 409', async () => {
      const respostas = await http
        .get(`/avaliacoes/${avaliacaoId}/respostas`)
        .set(auth(usuarioToken))
        .expect(200);
      expect(respostas.body).toHaveLength(30);
      const primeira = respostas.body[0];

      await http
        .post(`/avaliacoes/${avaliacaoId}/respostas`)
        .set(auth(usuarioToken))
        .send({
          perguntaId: primeira.perguntaId,
          alternativaId: primeira.alternativaId,
        })
        .expect(409);
    });

    it('calcula o resultado com o motor de pontuação e conclui a avaliação', async () => {
      const res = await http
        .post(`/avaliacoes/${avaliacaoId}/resultados`)
        .set(auth(usuarioToken))
        .expect(201);
      expect(res.body.concluidaEm).not.toBeNull();
      expect(res.body.ranking).toHaveLength(6);
      // DEV respondeu 4 nas 5 perguntas => 100%; as outras 0%
      expect(res.body.ranking[0]).toMatchObject({
        posicao: 1,
        codigo: 'DEV',
        percentual: 100,
        pontuacao: 20,
        pontuacaoMaxima: 20,
        principal: true,
      });
      expect(res.body.areaResultado.codigo).toBe('DEV');
      expect(res.body.perfilHibrido).toBe(false);
      expect(res.body.perfilEmDescoberta).toBe(false);
      expect(res.body.justificativa).toEqual(expect.any(String));
    });

    it('download do relatório concluído retorna um PDF', async () => {
      const res = await http
        .get(`/avaliacoes/${avaliacaoId}/relatorio`)
        .set(auth(usuarioToken))
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-type']).toMatch(/^application\/pdf/);
      expect(res.body.subarray(0, 4).toString('ascii')).toBe('%PDF');
    });

    it('histórico mostra a área principal e o percentual', async () => {
      const res = await http
        .get('/avaliacoes')
        .set(auth(usuarioToken))
        .expect(200);
      expect(res.body.data[0]).toMatchObject({
        id: avaliacaoId,
        percentualPrincipal: 100,
        areaResultado: { codigo: 'DEV' },
      });
    });

    it('avaliação concluída não aceita alterar respostas (409)', async () => {
      const respostas = await http
        .get(`/avaliacoes/${avaliacaoId}/respostas`)
        .set(auth(usuarioToken));
      await http
        .delete(`/respostas/${respostas.body[0].id}`)
        .set(auth(usuarioToken))
        .expect(409);
    });

    it('outro USUARIO não enxerga a avaliação (404)', async () => {
      await http
        .get(`/avaliacoes/${avaliacaoId}`)
        .set(auth(outroToken))
        .expect(404);
    });

    it('ADMIN enxerga a avaliação de qualquer usuário', async () => {
      await http
        .get(`/avaliacoes/${avaliacaoId}`)
        .set(auth(adminToken))
        .expect(200);
    });

    it('apagar o resultado reabre a avaliação', async () => {
      await http
        .delete(`/avaliacoes/${avaliacaoId}/resultados`)
        .set(auth(usuarioToken))
        .expect(204);
      const res = await http
        .get(`/avaliacoes/${avaliacaoId}/resultados`)
        .set(auth(usuarioToken))
        .expect(200);
      expect(res.body.concluidaEm).toBeNull();
      expect(res.body.ranking).toEqual([]);
    });

    it('pergunta já respondida não pode ser apagada (RN12): 409', async () => {
      await http
        .delete(`/perguntas/${questionario.perguntas[0].id}`)
        .set(auth(editorToken))
        .expect(409);
    });

    it('USUARIO remove a própria avaliação', async () => {
      await http
        .delete(`/avaliacoes/${avaliacaoId}`)
        .set(auth(usuarioToken))
        .expect(204);
    });
  });

  describe('gestão de perguntas (ADMIN/EDITOR)', () => {
    let perguntaId: string;

    it('USUARIO não acessa /admin/perguntas (403)', async () => {
      await http.get('/admin/perguntas').set(auth(usuarioToken)).expect(403);
    });

    it('EDITOR cria pergunta: código gerado e 5 alternativas da escala', async () => {
      const res = await http
        .post('/admin/perguntas')
        .set(auth(editorToken))
        .send({ enunciado: 'Gosto de revisar código de outras pessoas.', areaCodigo: 'dev' })
        .expect(201);
      perguntaId = res.body.id;
      expect(res.body.codigo).toMatch(/^DEV-\d+$/);
      expect(res.body.areaPerguntasAtivas).toBeGreaterThanOrEqual(6);

      const alternativas = await http
        .get(`/perguntas/${perguntaId}/alternativas`)
        .set(auth(editorToken))
        .expect(200);
      expect(alternativas.body).toHaveLength(5);
    });

    it('questionário continua com 30 perguntas (5 por área)', async () => {
      const res = await http
        .get('/avaliacoes/questionario')
        .set(auth(usuarioToken))
        .expect(200);
      expect(res.body.total).toBe(30);
    });

    it('pergunta sem respostas pode ser apagada (204)', async () => {
      await http.delete(`/perguntas/${perguntaId}`).set(auth(editorToken)).expect(204);
    });
  });

  describe('trilhas do usuário (progresso e favoritos)', () => {
    let areaId: string;
    let etapas: { id: string }[];

    it('lista as trilhas com progresso zerado', async () => {
      const res = await http
        .get('/minhas-trilhas')
        .set(auth(usuarioToken))
        .expect(200);
      expect(res.body.total).toBe(6);
      expect(res.body.data[0]).toMatchObject({ progresso: 0, favorita: false });
      areaId = res.body.data[0].areaId;
    });

    it('detalha a trilha e conclui etapas (PUT/DELETE progresso)', async () => {
      const trilha = await http
        .get(`/minhas-trilhas/${areaId}`)
        .set(auth(usuarioToken))
        .expect(200);
      etapas = trilha.body.etapas;
      expect(etapas).toHaveLength(5);
      expect(trilha.body.proximaEtapaId).toBe(etapas[0].id);

      const apos = await http
        .put(`/trilhas/${etapas[0].id}/progresso`)
        .set(auth(usuarioToken))
        .expect(200);
      expect(apos.body.progresso).toBe(20);
      expect(apos.body.proximaEtapaId).toBe(etapas[1].id);

      const desfeito = await http
        .delete(`/trilhas/${etapas[0].id}/progresso`)
        .set(auth(usuarioToken))
        .expect(200);
      expect(desfeito.body.progresso).toBe(0);
    });

    it('favorita e filtra por favoritos / recentes', async () => {
      await http.put(`/minhas-trilhas/${areaId}/favorita`).set(auth(usuarioToken)).expect(200);
      const fav = await http
        .get('/minhas-trilhas?filtro=favoritos')
        .set(auth(usuarioToken))
        .expect(200);
      expect(fav.body.data.map((t: { areaId: string }) => t.areaId)).toEqual([areaId]);

      await http.put(`/trilhas/${etapas[1].id}/progresso`).set(auth(usuarioToken)).expect(200);
      const recentes = await http
        .get('/minhas-trilhas?filtro=recentes')
        .set(auth(usuarioToken))
        .expect(200);
      expect(recentes.body.data).toHaveLength(1);

      // o progresso é individual: outro usuário continua zerado
      const outro = await http.get('/minhas-trilhas').set(auth(outroToken)).expect(200);
      expect(outro.body.data[0].progresso).toBe(0);
      await http.delete(`/minhas-trilhas/${areaId}/favorita`).set(auth(usuarioToken)).expect(200);
    });

    it('USUARIO não altera o catálogo de trilhas (403)', async () => {
      await http.delete(`/trilhas/${etapas[0].id}`).set(auth(usuarioToken)).expect(403);
    });
  });

  describe('documentação', () => {
    it('GET /openapi.json é público', async () => {
      const res = await http.get('/openapi.json').expect(200);
      expect(res.body.openapi).toMatch(/^3\./);
    });

    it('GET /docs é público', async () => {
      await http.get('/docs').expect(200);
    });
  });

  describe('middleware de autorização', () => {
    it('a interface antiga /web não existe mais (404)', async () => {
      await http.get('/web').set(auth(adminToken)).expect(404);
    });

    it('cookie não vale como autenticação na API (401)', async () => {
      await http.get('/areas').set('Cookie', 'techpath_token=qualquer').expect(401);
    });

    it('rota sem regra na tabela é negada (404)', async () => {
      await http.get('/rota-inexistente').set(auth(adminToken)).expect(404);
    });
  });

  describe('atualização de senha', () => {
    it('valida senha atual e bloqueia reutilização', async () => {
      const me = await http
        .get('/auth/me')
        .set(auth(usuarioToken))
        .expect(200);

      await http
        .patch(`/usuarios/${me.body.id}`)
        .set(auth(usuarioToken))
        .send({ senhaAtual: 'senha-errada', senha: 'senha-nova123' })
        // 400 (e não 401): o usuário está logado, só errou o campo.
        .expect(400);

      await http
        .patch(`/usuarios/${me.body.id}`)
        .set(auth(usuarioToken))
        .send({ senhaAtual: 'senha123', senha: 'senha123' })
        .expect(409);

      await http
        .patch(`/usuarios/${me.body.id}`)
        .set(auth(usuarioToken))
        .send({ senhaAtual: 'senha123', senha: 'senha-nova123' })
        .expect(200);
    });
  });
});
