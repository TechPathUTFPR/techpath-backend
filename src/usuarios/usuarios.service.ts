import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { PERFIS, PerfilUsuario } from '../auth/perfil.js';
import {
  exigirAlgumCampo,
  semUndefined,
  Validador,
} from '../common/validation.js';
import {
  lerPaginacao,
  montarPagina,
  PaginaQuery,
} from '../common/pagination.js';

const SALT_ROUNDS = 10;
// Hash usado quando o e-mail não existe, para o tempo de resposta do login
// ser parecido nos dois casos (evita descobrir e-mails cadastrados por timing).
const HASH_FALSO = bcrypt.hashSync('senha-falsa', SALT_ROUNDS);

/** Campos devolvidos pela API: nunca inclui o hash da senha. */
export const USUARIO_PUBLICO = {
  id: true,
  nome: true,
  email: true,
  dataNascimento: true,
  perfil: true,
  criadoEm: true,
} as const;

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(query: PaginaQuery) {
    const paginacao = lerPaginacao(query);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        select: USUARIO_PUBLICO,
        orderBy: { criadoEm: 'desc' },
        skip: paginacao.skip,
        take: paginacao.take,
      }),
      this.prisma.usuario.count(),
    ]);
    return montarPagina(data, total, paginacao);
  }

  /** Criação feita por um ADMIN (pode definir o perfil). */
  criar(body: unknown) {
    const v = new Validador(body);
    const nome = v.texto('nome', { max: 120 });
    const email = v.email();
    const senha = v.senha();
    const dataNascimento = v.data('dataNascimento');
    const perfil = v.opcao<PerfilUsuario>('perfil', PERFIS, false) ?? 'USUARIO';
    v.lancarSeInvalido();

    return this.criarUsuario({
      nome: nome!,
      email: email!,
      senha: senha!,
      dataNascimento,
      perfil,
    });
  }

  /** Cadastro público: o perfil é sempre USUARIO. */
  cadastrar(body: unknown) {
    const v = new Validador(body);
    const nome = v.texto('nome', { max: 120 });
    const email = v.email();
    const senha = v.senha();
    const dataNascimento = v.data('dataNascimento');
    v.lancarSeInvalido();

    return this.criarUsuario({
      nome: nome!,
      email: email!,
      senha: senha!,
      dataNascimento,
      perfil: 'USUARIO',
    });
  }

  async buscar(id: string) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: USUARIO_PUBLICO,
    });
    if (!usuario) throw new NotFoundException('Usuário não encontrado.');
    return usuario;
  }

  async atualizar(id: string, body: unknown) {
    const v = new Validador(body);
    const nome = v.texto('nome', { obrigatorio: false, max: 120 });
    const email = v.email('email', false);
    const senhaAtual = v.senhaParaConferir('senhaAtual');
    const senha = v.senha('senha', false);
    const dataNascimento = v.data('dataNascimento');
    const perfil = v.opcao<PerfilUsuario>('perfil', PERFIS, false);
    v.lancarSeInvalido();

    let senhaHash: string | undefined;
    if (senha !== undefined) {
      if (senhaAtual === undefined) {
        throw new BadRequestException('Informe a senha atual para alterar a senha.');
      }

      const usuario = await this.prisma.usuario.findUnique({
        where: { id },
        select: { senhaHash: true },
      });
      if (!usuario) throw new NotFoundException('Usuário não encontrado.');

      const atualConfere = await bcrypt.compare(senhaAtual, usuario.senhaHash);
      if (!atualConfere) {
        // 400 e não 401: o usuário está autenticado, só errou o campo.
        // Um 401 aqui faz o frontend tratar como sessão expirada e deslogar.
        throw new BadRequestException('Senha atual incorreta.');
      }

      const novaIgualAtual = await bcrypt.compare(senha, usuario.senhaHash);
      if (novaIgualAtual) {
        throw new ConflictException('A nova senha deve ser diferente da senha atual.');
      }

      senhaHash = await bcrypt.hash(senha, SALT_ROUNDS);
    }

    // Quem pode mudar o perfil é decidido no AutorizacaoMiddleware.
    const dados = semUndefined({
      nome,
      email,
      dataNascimento,
      perfil,
      senhaHash,
    });
    exigirAlgumCampo(dados);

    return this.prisma.usuario.update({
      where: { id },
      data: dados,
      select: USUARIO_PUBLICO,
    });
  }

  async remover(id: string) {
    await this.prisma.usuario.delete({ where: { id } });
  }

  /** Usado pelo login: confere e-mail e senha e devolve o usuário público. */
  async validarCredenciais(email: string, senha: string) {
    const usuario = await this.prisma.usuario.findUnique({ where: { email } });
    const confere = await bcrypt.compare(
      senha,
      usuario?.senhaHash ?? HASH_FALSO,
    );

    if (!usuario || !confere) {
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }

    const { senhaHash: _senhaHash, ...publico } = usuario;
    return publico;
  }

  private async criarUsuario(dados: {
    nome: string;
    email: string;
    senha: string;
    dataNascimento?: Date | null;
    perfil: PerfilUsuario;
  }) {
    return this.prisma.usuario.create({
      data: {
        nome: dados.nome,
        email: dados.email,
        senhaHash: await bcrypt.hash(dados.senha, SALT_ROUNDS),
        dataNascimento: dados.dataNascimento ?? null,
        perfil: dados.perfil,
      },
      select: USUARIO_PUBLICO,
    });
  }
}
