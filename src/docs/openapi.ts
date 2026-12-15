/**
 * Especificação OpenAPI 3.0 da API TechPath.
 *
 * É servida em GET /openapi.json e exibida em GET /docs (Swagger UI).
 * Para manter a documentação coerente, as rotas são descritas com a
 * função `op()`, que monta automaticamente a seção de perfis permitidos
 * e a lista de códigos de retorno.
 */

type Json = Record<string, unknown>;
type Acesso = 'publica' | 'autenticado' | readonly string[];

const ref = (nome: string): Json => ({ $ref: `#/components/schemas/${nome}` });
const resposta = (codigo: string): Json => ({
  $ref: `#/components/responses/${codigo}`,
});
const json = (schema: Json, example?: unknown): Json => ({
  'application/json': example === undefined ? { schema } : { schema, example },
});
const uuid: Json = { type: 'string', format: 'uuid' };
const dataHora: Json = { type: 'string', format: 'date-time' };

const pathParam = (name: string, description: string): Json => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: uuid,
});
const queryParam = (name: string, description: string, schema: Json): Json => ({
  name,
  in: 'query',
  required: false,
  description,
  schema,
});
const paginacao: Json[] = [
  queryParam('page', 'Número da página (começa em 1).', {
    type: 'integer',
    minimum: 1,
    default: 1,
  }),
  queryParam('limit', 'Itens por página (máximo 100).', {
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 20,
  }),
];

const paginado = (item: string): Json => ({
  type: 'object',
  properties: {
    data: { type: 'array', items: ref(item) },
    meta: {
      type: 'object',
      properties: {
        page: { type: 'integer' },
        limit: { type: 'integer' },
        total: { type: 'integer' },
        totalPages: { type: 'integer' },
      },
    },
  },
});

interface Operacao {
  tag: string;
  resumo: string;
  descricao?: string;
  acesso: Acesso;
  /** Regra extra de acesso (ex.: dono do recurso). */
  regra?: string;
  params?: Json[];
  body?: { schema: string; example?: unknown };
  sucesso: { codigo: '200' | '201' | '204'; descricao: string; schema?: Json };
  /** Códigos de erro adicionais além dos calculados automaticamente. */
  extras?: string[];
}

function op(o: Operacao): Json {
  const publica = o.acesso === 'publica';
  const restrito = Array.isArray(o.acesso);
  const acessoTexto = publica
    ? 'Rota pública (não exige token).'
    : restrito
      ? `Perfis permitidos: ${(o.acesso as readonly string[]).join(', ')}.`
      : 'Qualquer usuário autenticado.';

  const descricao = [o.descricao, acessoTexto, o.regra]
    .filter(Boolean)
    .join('\n\n');

  const parametros = o.params ?? [];
  const temPath = parametros.some((p) => p.in === 'path');
  const temQuery = parametros.some((p) => p.in === 'query');

  const codigos = new Set<string>(o.extras ?? []);
  if (o.body || temQuery) codigos.add('400');
  if (!publica) codigos.add('401');
  if (restrito || o.regra) codigos.add('403');
  if (temPath) codigos.add('404');

  const respostas: Json = {
    [o.sucesso.codigo]: {
      description: o.sucesso.descricao,
      ...(o.sucesso.schema
        ? { content: json(o.sucesso.schema) }
        : {}),
    },
  };
  for (const codigo of [...codigos].sort()) {
    respostas[codigo] = resposta(codigo);
  }

  return {
    tags: [o.tag],
    summary: o.resumo,
    description: descricao,
    ...(publica ? { security: [] } : {}),
    ...(parametros.length ? { parameters: parametros } : {}),
    ...(o.body
      ? {
          requestBody: {
            required: true,
            content: json(ref(o.body.schema), o.body.example),
          },
        }
      : {}),
    responses: respostas,
  };
}

const ADMIN = ['ADMIN'] as const;
const CATALOGO = ['ADMIN', 'EDITOR'] as const;
const DONO = ['ADMIN', 'USUARIO'] as const;
const id = pathParam('id', 'Identificador (UUID).');

const paths: Record<string, Record<string, Json>> = {
  '/': {
    get: op({
      tag: 'Sistema',
      resumo: 'Verifica se a API está no ar',
      acesso: 'publica',
      sucesso: { codigo: '200', descricao: 'API em funcionamento.' },
    }),
  },

  // ---------------- Autenticação ----------------
  '/auth/register': {
    post: op({
      tag: 'Autenticação',
      resumo: 'Cadastra um novo usuário',
      descricao:
        'Cria um usuário com perfil USUARIO e já devolve o token de acesso.',
      acesso: 'publica',
      body: {
        schema: 'CadastroInput',
        example: {
          nome: 'Maria Silva',
          email: 'maria@example.com',
          senha: 'minhasenha123',
        },
      },
      sucesso: {
        codigo: '201',
        descricao: 'Usuário criado.',
        schema: ref('TokenResposta'),
      },
      extras: ['409'],
    }),
  },
  '/auth/login': {
    post: op({
      tag: 'Autenticação',
      resumo: 'Autentica um usuário e devolve o token JWT',
      descricao:
        'Envie o token nas demais rotas no header `Authorization: Bearer <accessToken>`.',
      acesso: 'publica',
      body: {
        schema: 'LoginInput',
        example: { email: 'maria@example.com', senha: 'minhasenha123' },
      },
      sucesso: {
        codigo: '200',
        descricao: 'Autenticado.',
        schema: ref('TokenResposta'),
      },
      extras: ['401'],
    }),
  },
  '/auth/me': {
    get: op({
      tag: 'Autenticação',
      resumo: 'Dados do usuário dono do token',
      acesso: 'autenticado',
      sucesso: {
        codigo: '200',
        descricao: 'Usuário autenticado.',
        schema: ref('Usuario'),
      },
    }),
  },

  // ---------------- Usuários ----------------
  '/usuarios': {
    get: op({
      tag: 'Usuários',
      resumo: 'Lista usuários (paginado)',
      acesso: ADMIN,
      params: paginacao,
      sucesso: {
        codigo: '200',
        descricao: 'Página de usuários.',
        schema: paginado('Usuario'),
      },
    }),
    post: op({
      tag: 'Usuários',
      resumo: 'Cria um usuário definindo o perfil',
      acesso: ADMIN,
      body: {
        schema: 'UsuarioCriar',
        example: {
          nome: 'Carlos Editor',
          email: 'carlos@example.com',
          senha: 'senha-forte',
          perfil: 'EDITOR',
        },
      },
      sucesso: {
        codigo: '201',
        descricao: 'Usuário criado.',
        schema: ref('Usuario'),
      },
      extras: ['409'],
    }),
  },
  '/usuarios/{id}': {
    get: op({
      tag: 'Usuários',
      resumo: 'Busca um usuário',
      acesso: 'autenticado',
      regra: 'Um USUARIO ou EDITOR só pode consultar os próprios dados.',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Usuário encontrado.',
        schema: ref('Usuario'),
      },
    }),
    patch: op({
      tag: 'Usuários',
      resumo: 'Atualiza parcialmente um usuário',
      acesso: 'autenticado',
      regra:
        'Um USUARIO ou EDITOR só pode alterar os próprios dados e não pode alterar o campo `perfil` (somente ADMIN).',
      params: [id],
      body: { schema: 'UsuarioAtualizar', example: { nome: 'Novo Nome' } },
      sucesso: {
        codigo: '200',
        descricao: 'Usuário atualizado.',
        schema: ref('Usuario'),
      },
      extras: ['409'],
    }),
    delete: op({
      tag: 'Usuários',
      resumo: 'Remove um usuário',
      descricao: 'Remove também as avaliações do usuário (cascata).',
      acesso: 'autenticado',
      regra: 'Um USUARIO ou EDITOR só pode remover a própria conta.',
      params: [id],
      sucesso: { codigo: '204', descricao: 'Removido.' },
    }),
  },

  // ---------------- Áreas ----------------
  '/areas': {
    get: op({
      tag: 'Áreas',
      resumo: 'Lista áreas (paginado)',
      acesso: 'autenticado',
      params: paginacao,
      sucesso: {
        codigo: '200',
        descricao: 'Página de áreas.',
        schema: paginado('Area'),
      },
    }),
    post: op({
      tag: 'Áreas',
      resumo: 'Cria uma área',
      acesso: CATALOGO,
      body: {
        schema: 'AreaInput',
        example: { nome: 'QA', descricao: 'Garantia de qualidade', icone: 'bug' },
      },
      sucesso: { codigo: '201', descricao: 'Área criada.', schema: ref('Area') },
    }),
  },
  '/areas/{id}': {
    get: op({
      tag: 'Áreas',
      resumo: 'Busca uma área',
      acesso: 'autenticado',
      params: [id],
      sucesso: { codigo: '200', descricao: 'Área.', schema: ref('Area') },
    }),
    patch: op({
      tag: 'Áreas',
      resumo: 'Atualiza parcialmente uma área',
      acesso: CATALOGO,
      params: [id],
      body: { schema: 'AreaAtualizar', example: { descricao: 'Nova descrição' } },
      sucesso: {
        codigo: '200',
        descricao: 'Área atualizada.',
        schema: ref('Area'),
      },
    }),
    delete: op({
      tag: 'Áreas',
      resumo: 'Remove uma área',
      descricao:
        'Remove também trilhas, pesos e resultados da área (cascata). Retorna 409 se a área for a área vencedora de alguma avaliação.',
      acesso: CATALOGO,
      params: [id],
      sucesso: { codigo: '204', descricao: 'Removida.' },
      extras: ['409'],
    }),
  },
  '/areas/{id}/trilhas': {
    get: op({
      tag: 'Áreas',
      resumo: 'Lista as trilhas de conteúdo de uma área (1:N)',
      acesso: 'autenticado',
      params: [id, ...paginacao],
      sucesso: {
        codigo: '200',
        descricao: 'Página de trilhas da área.',
        schema: paginado('Trilha'),
      },
    }),
  },

  // ---------------- Trilhas ----------------
  '/trilhas': {
    get: op({
      tag: 'Trilhas',
      resumo: 'Lista trilhas de conteúdo (paginado, com filtros)',
      acesso: 'autenticado',
      params: [
        queryParam('areaId', 'Filtra por área.', uuid),
        queryParam('tipo', 'Filtra por tipo (curso, vídeo, artigo...).', {
          type: 'string',
        }),
        queryParam('nivel', 'Filtra por nível (basico, intermediario...).', {
          type: 'string',
        }),
        ...paginacao,
      ],
      sucesso: {
        codigo: '200',
        descricao: 'Página de trilhas.',
        schema: paginado('Trilha'),
      },
    }),
    post: op({
      tag: 'Trilhas',
      resumo: 'Cria uma trilha de conteúdo',
      acesso: CATALOGO,
      body: {
        schema: 'TrilhaInput',
        example: {
          areaId: '3f2c1d9e-8a47-4b6e-9c55-0d1e2f3a4b5c',
          titulo: 'Introdução ao Docker',
          url: 'https://example.com/docker',
          tipo: 'curso',
          nivel: 'basico',
        },
      },
      sucesso: {
        codigo: '201',
        descricao: 'Trilha criada.',
        schema: ref('Trilha'),
      },
    }),
  },
  '/trilhas/{id}': {
    get: op({
      tag: 'Trilhas',
      resumo: 'Busca uma trilha',
      acesso: 'autenticado',
      params: [id],
      sucesso: { codigo: '200', descricao: 'Trilha.', schema: ref('Trilha') },
    }),
    patch: op({
      tag: 'Trilhas',
      resumo: 'Atualiza parcialmente uma trilha',
      acesso: CATALOGO,
      params: [id],
      body: { schema: 'TrilhaAtualizar', example: { nivel: 'intermediario' } },
      sucesso: {
        codigo: '200',
        descricao: 'Trilha atualizada.',
        schema: ref('Trilha'),
      },
    }),
    delete: op({
      tag: 'Trilhas',
      resumo: 'Remove uma trilha',
      acesso: CATALOGO,
      params: [id],
      sucesso: { codigo: '204', descricao: 'Removida.' },
    }),
  },

  // ---------------- Perguntas ----------------
  '/perguntas': {
    get: op({
      tag: 'Perguntas',
      resumo: 'Lista perguntas ordenadas (paginado)',
      descricao:
        'O perfil USUARIO enxerga somente perguntas ativas. Para ADMIN/EDITOR o filtro `ativa` é opcional.',
      acesso: 'autenticado',
      params: [
        queryParam('ativa', 'Filtra por ativa (true/false). Só ADMIN/EDITOR.', {
          type: 'boolean',
        }),
        queryParam(
          'comAlternativas',
          'Se true, inclui as alternativas e seus pesos em cada pergunta.',
          { type: 'boolean' },
        ),
        ...paginacao,
      ],
      sucesso: {
        codigo: '200',
        descricao: 'Página de perguntas.',
        schema: paginado('Pergunta'),
      },
    }),
    post: op({
      tag: 'Perguntas',
      resumo: 'Cria uma pergunta',
      acesso: CATALOGO,
      body: {
        schema: 'PerguntaInput',
        example: { enunciado: 'Qual atividade você prefere?', ordem: 21 },
      },
      sucesso: {
        codigo: '201',
        descricao: 'Pergunta criada.',
        schema: ref('Pergunta'),
      },
    }),
  },
  '/perguntas/{id}': {
    get: op({
      tag: 'Perguntas',
      resumo: 'Busca uma pergunta com alternativas e pesos',
      acesso: 'autenticado',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Pergunta.',
        schema: ref('PerguntaCompleta'),
      },
    }),
    patch: op({
      tag: 'Perguntas',
      resumo: 'Atualiza parcialmente uma pergunta',
      acesso: CATALOGO,
      params: [id],
      body: { schema: 'PerguntaAtualizar', example: { ativa: false } },
      sucesso: {
        codigo: '200',
        descricao: 'Pergunta atualizada.',
        schema: ref('Pergunta'),
      },
    }),
    delete: op({
      tag: 'Perguntas',
      resumo: 'Remove uma pergunta',
      descricao:
        'Remove também as alternativas (cascata). Retorna 409 se a pergunta já foi respondida em alguma avaliação; nesse caso use `ativa: false`.',
      acesso: CATALOGO,
      params: [id],
      sucesso: { codigo: '204', descricao: 'Removida.' },
      extras: ['409'],
    }),
  },
  '/perguntas/{id}/alternativas': {
    get: op({
      tag: 'Perguntas',
      resumo: 'Lista as alternativas de uma pergunta (1:N)',
      acesso: 'autenticado',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Alternativas com seus pesos.',
        schema: { type: 'array', items: ref('AlternativaComPesos') },
      },
    }),
    post: op({
      tag: 'Perguntas',
      resumo: 'Cria uma alternativa para a pergunta',
      acesso: CATALOGO,
      params: [id],
      body: {
        schema: 'AlternativaInput',
        example: { texto: 'Automatizar o processo de entrega' },
      },
      sucesso: {
        codigo: '201',
        descricao: 'Alternativa criada.',
        schema: ref('Alternativa'),
      },
    }),
  },

  // ---------------- Alternativas e pesos (N:N) ----------------
  '/alternativas': {
    get: op({
      tag: 'Alternativas',
      resumo: 'Lista alternativas (paginado)',
      acesso: 'autenticado',
      params: [
        queryParam('perguntaId', 'Filtra por pergunta.', uuid),
        ...paginacao,
      ],
      sucesso: {
        codigo: '200',
        descricao: 'Página de alternativas.',
        schema: paginado('AlternativaComPesos'),
      },
    }),
  },
  '/alternativas/{id}': {
    get: op({
      tag: 'Alternativas',
      resumo: 'Busca uma alternativa com seus pesos',
      acesso: 'autenticado',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Alternativa.',
        schema: ref('AlternativaComPesos'),
      },
    }),
    patch: op({
      tag: 'Alternativas',
      resumo: 'Altera o texto de uma alternativa',
      acesso: CATALOGO,
      params: [id],
      body: { schema: 'AlternativaInput', example: { texto: 'Novo texto' } },
      sucesso: {
        codigo: '200',
        descricao: 'Alternativa atualizada.',
        schema: ref('Alternativa'),
      },
    }),
    delete: op({
      tag: 'Alternativas',
      resumo: 'Remove uma alternativa',
      descricao:
        'Remove também seus pesos. Retorna 409 se a alternativa já foi escolhida em alguma resposta.',
      acesso: CATALOGO,
      params: [id],
      sucesso: { codigo: '204', descricao: 'Removida.' },
      extras: ['409'],
    }),
  },
  '/alternativas/{id}/pesos': {
    get: op({
      tag: 'Alternativas',
      resumo: 'Lista os pesos da alternativa por área (N:N)',
      acesso: 'autenticado',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Pesos da alternativa.',
        schema: { type: 'array', items: ref('AlternativaPeso') },
      },
    }),
  },
  '/alternativas/{id}/pesos/{areaId}': {
    put: op({
      tag: 'Alternativas',
      resumo: 'Define (cria ou substitui) o peso da alternativa para a área',
      descricao:
        'Relacionamento N:N entre Alternativa e Área. A operação é idempotente.',
      acesso: CATALOGO,
      params: [id, pathParam('areaId', 'Identificador da área (UUID).')],
      body: { schema: 'PesoInput', example: { peso: 3 } },
      sucesso: {
        codigo: '200',
        descricao: 'Peso gravado.',
        schema: ref('AlternativaPeso'),
      },
    }),
    delete: op({
      tag: 'Alternativas',
      resumo: 'Remove o vínculo entre a alternativa e a área',
      acesso: CATALOGO,
      params: [id, pathParam('areaId', 'Identificador da área (UUID).')],
      sucesso: { codigo: '204', descricao: 'Removido.' },
    }),
  },

  // ---------------- Avaliações ----------------
  '/admin/perguntas': {
    get: op({
      tag: 'Gestão de perguntas',
      resumo: 'Lista as perguntas (ativas e inativas) com a área',
      acesso: CATALOGO,
      params: [
        queryParam('areaCodigo', 'Filtra pelo código da área (ex.: DEV).', { type: 'string' }),
        queryParam('ativa', 'Filtra por ativas (true) ou inativas (false).', { type: 'string', enum: ['true', 'false'] }),
      ],
      sucesso: {
        codigo: '200',
        descricao: 'Lista de perguntas.',
        schema: { type: 'array', items: ref('PerguntaAdmin') },
      },
    }),
    post: op({
      tag: 'Gestão de perguntas',
      resumo: 'Cria uma pergunta numa área',
      descricao:
        'O código (ex.: DEV-06) é gerado pelo sistema. A pergunta nasce com as 5 alternativas da escala (0 a 4). A resposta informa `areaElegivel` (RN13: a área só entra no questionário se estiver ativa e tiver 5+ perguntas ativas).',
      acesso: CATALOGO,
      body: {
        schema: 'PerguntaAdminCriar',
        example: { enunciado: 'Gosto de revisar código de outras pessoas.', areaCodigo: 'DEV' },
      },
      sucesso: { codigo: '201', descricao: 'Pergunta criada.', schema: ref('PerguntaAdmin') },
    }),
  },
  '/admin/perguntas/{id}': {
    get: op({
      tag: 'Gestão de perguntas',
      resumo: 'Busca uma pergunta',
      acesso: CATALOGO,
      params: [id],
      sucesso: { codigo: '200', descricao: 'Pergunta.', schema: ref('PerguntaAdmin') },
    }),
    patch: op({
      tag: 'Gestão de perguntas',
      resumo: 'Edita ou (des)ativa uma pergunta',
      descricao:
        'Não existe DELETE aqui (RN12): perguntas são desativadas com `ativa: false`. Corrigir o texto mantém o código. Mudar de área move os pesos das alternativas.',
      acesso: CATALOGO,
      params: [id],
      body: { schema: 'PerguntaAdminAtualizar', example: { ativa: false } },
      sucesso: { codigo: '200', descricao: 'Pergunta atualizada.', schema: ref('PerguntaAdmin') },
    }),
  },
  '/minhas-trilhas': {
    get: op({
      tag: 'Minhas trilhas',
      resumo: 'Trilhas de estudo com o progresso do usuário',
      descricao: 'Uma trilha por área ativa (etapas = tabela trilhas_conteudo).',
      acesso: 'autenticado',
      params: [
        queryParam('filtro', 'todos (padrão), favoritos ou recentes (com atividade, mais recentes primeiro).', {
          type: 'string',
          enum: ['todos', 'favoritos', 'recentes'],
        }),
      ],
      sucesso: {
        codigo: '200',
        descricao: 'Trilhas.',
        schema: ref('ListaTrilhas'),
      },
    }),
  },
  '/minhas-trilhas/{areaId}': {
    get: op({
      tag: 'Minhas trilhas',
      resumo: 'Trilha completa de uma área, com etapas e conclusão',
      acesso: 'autenticado',
      params: [pathParam('areaId', 'Id da área.')],
      sucesso: { codigo: '200', descricao: 'Trilha.', schema: ref('TrilhaDoUsuario') },
    }),
  },
  '/minhas-trilhas/{areaId}/favorita': {
    put: op({
      tag: 'Minhas trilhas',
      resumo: 'Favorita a trilha (tabela N:N trilha_favorita)',
      acesso: 'autenticado',
      params: [pathParam('areaId', 'Id da área.')],
      sucesso: { codigo: '200', descricao: 'Favoritada.', schema: ref('Favorita') },
    }),
    delete: op({
      tag: 'Minhas trilhas',
      resumo: 'Remove a trilha dos favoritos',
      acesso: 'autenticado',
      params: [pathParam('areaId', 'Id da área.')],
      sucesso: { codigo: '200', descricao: 'Removida dos favoritos.', schema: ref('Favorita') },
    }),
  },
  '/trilhas/{id}/progresso': {
    put: op({
      tag: 'Minhas trilhas',
      resumo: 'Marca a etapa como concluída (tabela N:N progresso_trilha)',
      descricao: 'Idempotente. Devolve a trilha atualizada.',
      acesso: 'autenticado',
      params: [id],
      sucesso: { codigo: '200', descricao: 'Trilha atualizada.', schema: ref('TrilhaDoUsuario') },
    }),
    delete: op({
      tag: 'Minhas trilhas',
      resumo: 'Desfaz a conclusão da etapa',
      acesso: 'autenticado',
      params: [id],
      sucesso: { codigo: '200', descricao: 'Trilha atualizada.', schema: ref('TrilhaDoUsuario') },
    }),
  },
  '/avaliacoes/questionario': {
    get: op({
      tag: 'Avaliações',
      resumo: 'Perguntas do questionário v1',
      descricao:
        '30 afirmações (5 por área, intercaladas) com a escala de 0 a 4. Não revela a área nem o peso de cada pergunta. Retorna 409 se alguma área não tiver 5 perguntas ativas.',
      acesso: DONO,
      sucesso: { codigo: '200', descricao: 'Questionário.', schema: ref('Questionario') },
      extras: ['409'],
    }),
  },
  '/avaliacoes/{id}/relatorio': {
    get: op({
      tag: 'Resultados',
      resumo: 'Relatório do perfil em PDF (A4)',
      descricao: 'Só para avaliação concluída (409 caso contrário). Resposta `application/pdf`.',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      sucesso: { codigo: '200', descricao: 'Arquivo PDF.' },
      extras: ['409'],
    }),
  },
  '/avaliacoes': {
    get: op({
      tag: 'Avaliações',
      resumo: 'Lista avaliações (paginado)',
      acesso: DONO,
      regra:
        'USUARIO vê apenas as próprias avaliações. ADMIN vê todas e pode filtrar por `usuarioId`.',
      params: [
        queryParam('usuarioId', 'Filtra por usuário (somente ADMIN).', uuid),
        ...paginacao,
      ],
      sucesso: {
        codigo: '200',
        descricao: 'Página de avaliações.',
        schema: paginado('Avaliacao'),
      },
    }),
    post: op({
      tag: 'Avaliações',
      resumo: 'Inicia uma avaliação',
      descricao:
        'Cria a avaliação para o usuário do token. ADMIN pode informar `usuarioId` para criá-la em nome de outro usuário.',
      acesso: DONO,
      body: { schema: 'AvaliacaoCriar', example: {} },
      sucesso: {
        codigo: '201',
        descricao: 'Avaliação iniciada.',
        schema: ref('Avaliacao'),
      },
    }),
  },
  '/avaliacoes/{id}': {
    get: op({
      tag: 'Avaliações',
      resumo: 'Busca uma avaliação',
      acesso: DONO,
      regra:
        'USUARIO só acessa as próprias avaliações; para as de outros usuários a resposta é 404.',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Avaliação, com a área resultado e a contagem de respostas.',
        schema: ref('AvaliacaoDetalhada'),
      },
    }),
    patch: op({
      tag: 'Avaliações',
      resumo: 'Corrige campos da avaliação (uso administrativo)',
      acesso: ADMIN,
      params: [id],
      body: {
        schema: 'AvaliacaoAtualizar',
        example: { concluidaEm: null, areaResultadoId: null },
      },
      sucesso: {
        codigo: '200',
        descricao: 'Avaliação atualizada.',
        schema: ref('Avaliacao'),
      },
    }),
    delete: op({
      tag: 'Avaliações',
      resumo: 'Remove uma avaliação',
      descricao: 'Remove também respostas e resultados (cascata).',
      acesso: DONO,
      regra: 'USUARIO só remove as próprias avaliações.',
      params: [id],
      sucesso: { codigo: '204', descricao: 'Removida.' },
    }),
  },
  '/avaliacoes/{id}/respostas': {
    get: op({
      tag: 'Respostas',
      resumo: 'Lista as respostas da avaliação (1:N)',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Respostas com pergunta e alternativa.',
        schema: { type: 'array', items: ref('Resposta') },
      },
    }),
    put: op({
      tag: 'Respostas',
      resumo: 'Salva várias respostas de uma vez',
      descricao:
        'Cria as respostas novas e troca a alternativa das já existentes (upsert por pergunta), em uma única transação. Evita uma requisição por pergunta. Cada alternativa precisa pertencer à sua pergunta e a pergunta precisa estar ativa. Retorna 409 se a avaliação já foi concluída.',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      body: {
        schema: 'RespostaLote',
        example: {
          respostas: [
            {
              perguntaId: '3f2c1d9e-8a47-4b6e-9c55-0d1e2f3a4b5c',
              alternativaId: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
            },
          ],
        },
      },
      sucesso: {
        codigo: '200',
        descricao: 'Todas as respostas da avaliação, após o salvamento.',
        schema: { type: 'array', items: ref('Resposta') },
      },
      extras: ['409'],
    }),
    post: op({
      tag: 'Respostas',
      resumo: 'Registra a resposta a uma pergunta',
      descricao:
        'A alternativa precisa pertencer à pergunta. Cada pergunta só pode ser respondida uma vez por avaliação (409 se repetir; use PATCH /respostas/{id}). Retorna 409 se a avaliação já foi concluída.',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      body: {
        schema: 'RespostaCriar',
        example: {
          perguntaId: '3f2c1d9e-8a47-4b6e-9c55-0d1e2f3a4b5c',
          alternativaId: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
        },
      },
      sucesso: {
        codigo: '201',
        descricao: 'Resposta registrada.',
        schema: ref('Resposta'),
      },
      extras: ['409'],
    }),
  },
  '/avaliacoes/{id}/resultados': {
    post: op({
      tag: 'Resultados',
      resumo: 'Calcula (ou recalcula) o resultado da avaliação',
      descricao:
        'Calcula o perfil com o motor de pontuação do questionário v1 (5 respostas de 0 a 4 por área; afinidade = pontos / 20; desempate por respostas de valor 4 e depois pela ordem das áreas), grava o ranking (tabela resultado_area), define a área principal e marca a avaliação como concluída. Retorna 409 se faltarem respostas. Chamar novamente recalcula o resultado.',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      sucesso: {
        codigo: '201',
        descricao: 'Resultado calculado.',
        schema: ref('ResultadoResposta'),
      },
      extras: ['409'],
    }),
    put: op({
      tag: 'Resultados',
      resumo: 'Recalcula o resultado da avaliação (Update de resultado_area)',
      descricao:
        'Refaz o ranking com as respostas atuais, substituindo o resultado anterior. Retorna 409 se faltarem respostas.',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Resultado recalculado.',
        schema: ref('ResultadoResposta'),
      },
      extras: ['409'],
    }),
    get: op({
      tag: 'Resultados',
      resumo: 'Consulta o ranking de áreas da avaliação',
      descricao:
        'Inclui posição, pontuação, percentual, justificativa de cada área e os indicadores de perfil (híbrido, em descoberta, respostas uniformes). Se o resultado ainda não foi calculado, `ranking` vem vazio e `concluidaEm` nulo.',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Ranking de áreas.',
        schema: ref('ResultadoResposta'),
      },
    }),
    delete: op({
      tag: 'Resultados',
      resumo: 'Apaga o resultado e reabre a avaliação',
      descricao:
        'Remove o ranking, limpa `concluidaEm` e `areaResultadoId`, permitindo alterar respostas e recalcular.',
      acesso: DONO,
      regra: 'USUARIO só acessa as próprias avaliações.',
      params: [id],
      sucesso: { codigo: '204', descricao: 'Resultado removido.' },
    }),
  },
  '/respostas/{id}': {
    get: op({
      tag: 'Respostas',
      resumo: 'Busca uma resposta',
      acesso: DONO,
      regra: 'USUARIO só acessa respostas das próprias avaliações.',
      params: [id],
      sucesso: {
        codigo: '200',
        descricao: 'Resposta.',
        schema: ref('Resposta'),
      },
    }),
    patch: op({
      tag: 'Respostas',
      resumo: 'Troca a alternativa escolhida',
      descricao:
        'A nova alternativa precisa pertencer à mesma pergunta. Retorna 409 se a avaliação já foi concluída.',
      acesso: DONO,
      regra: 'USUARIO só acessa respostas das próprias avaliações.',
      params: [id],
      body: {
        schema: 'RespostaAtualizar',
        example: { alternativaId: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' },
      },
      sucesso: {
        codigo: '200',
        descricao: 'Resposta atualizada.',
        schema: ref('Resposta'),
      },
      extras: ['409'],
    }),
    delete: op({
      tag: 'Respostas',
      resumo: 'Remove uma resposta',
      descricao: 'Retorna 409 se a avaliação já foi concluída.',
      acesso: DONO,
      regra: 'USUARIO só acessa respostas das próprias avaliações.',
      params: [id],
      sucesso: { codigo: '204', descricao: 'Removida.' },
      extras: ['409'],
    }),
  },
};

const objeto = (
  properties: Record<string, Json>,
  required: string[] = [],
): Json => ({
  type: 'object',
  properties,
  ...(required.length ? { required } : {}),
});
const texto = (extra: Json = {}): Json => ({ type: 'string', ...extra });
const nullable = (schema: Json): Json => ({ ...schema, nullable: true });
const perfil: Json = { type: 'string', enum: ['ADMIN', 'EDITOR', 'USUARIO'] };

const schemas: Record<string, Json> = {
  Erro: objeto({
    statusCode: { type: 'integer', example: 400 },
    message: {
      oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    },
    error: texto({ example: 'Bad Request' }),
  }),
  Usuario: objeto({
    id: uuid,
    nome: texto(),
    email: texto({ format: 'email' }),
    dataNascimento: nullable(dataHora),
    perfil,
    criadoEm: dataHora,
  }),
  CadastroInput: objeto(
    {
      nome: texto({ maxLength: 120 }),
      email: texto({ format: 'email' }),
      senha: texto({ minLength: 6, maxLength: 72, format: 'password' }),
      dataNascimento: texto({ format: 'date' }),
    },
    ['nome', 'email', 'senha'],
  ),
  LoginInput: objeto(
    { email: texto({ format: 'email' }), senha: texto({ format: 'password' }) },
    ['email', 'senha'],
  ),
  TokenResposta: objeto({
    accessToken: texto({ description: 'JWT assinado (HS256).' }),
    tokenType: texto({ example: 'Bearer' }),
    expiresIn: { type: 'integer', description: 'Validade em segundos.' },
    usuario: ref('Usuario'),
  }),
  UsuarioCriar: objeto(
    {
      nome: texto({ maxLength: 120 }),
      email: texto({ format: 'email' }),
      senha: texto({ minLength: 6, maxLength: 72, format: 'password' }),
      dataNascimento: texto({ format: 'date' }),
      perfil,
    },
    ['nome', 'email', 'senha'],
  ),
  UsuarioAtualizar: objeto({
    nome: texto({ maxLength: 120 }),
    email: texto({ format: 'email' }),
    senhaAtual: texto({ maxLength: 72, format: 'password', description: 'Obrigatória quando senha for informada. Só é comparada com a senha salva.' }),
    senha: texto({ minLength: 6, maxLength: 72, format: 'password' }),
    dataNascimento: nullable(texto({ format: 'date' })),
    perfil,
  }),
  Area: objeto({
    id: uuid,
    codigo: nullable(texto({ example: 'DEV', description: 'Código estável (DEV, UX, QA, DSO, DAD, PRD).' })),
    nome: texto(),
    ativa: { type: 'boolean' },
    ordem: { type: 'integer' },
    descricao: nullable(texto()),
    icone: nullable(texto()),
  }),
  AreaInput: objeto(
    {
      nome: texto({ maxLength: 100 }),
      codigo: texto({ minLength: 2, maxLength: 10, example: 'DEV' }),
      ativa: { type: 'boolean', default: true },
      ordem: { type: 'integer', minimum: 0 },
      descricao: nullable(texto()),
      icone: nullable(texto()),
    },
    ['nome'],
  ),
  AreaAtualizar: objeto({
    nome: texto({ maxLength: 100 }),
    codigo: texto({ minLength: 2, maxLength: 10 }),
    ativa: { type: 'boolean' },
    ordem: { type: 'integer', minimum: 0 },
    descricao: nullable(texto()),
    icone: nullable(texto()),
  }),
  Trilha: objeto({
    id: uuid,
    areaId: uuid,
    ordem: { type: 'integer', description: 'Posição da etapa na trilha da área.' },
    titulo: texto(),
    descricao: nullable(texto()),
    motivo: nullable(texto({ description: '"Por que é importante?"' })),
    topicos: { type: 'array', items: texto(), description: '"O que você vai aprender?"' },
    url: texto(),
    tipo: texto({ example: 'curso' }),
    nivel: texto({ example: 'basico' }),
  }),
  TrilhaInput: objeto(
    {
      areaId: uuid,
      titulo: texto({ maxLength: 200 }),
      url: texto({ maxLength: 2000 }),
      tipo: texto({ maxLength: 50 }),
      nivel: texto({ maxLength: 50 }),
      ordem: { type: 'integer', minimum: 0 },
      descricao: nullable(texto({ maxLength: 500 })),
      motivo: nullable(texto({ maxLength: 2000 })),
      topicos: { type: 'array', maxItems: 20, items: texto({ maxLength: 300 }) },
    },
    ['areaId', 'titulo', 'url', 'tipo', 'nivel'],
  ),
  TrilhaAtualizar: objeto({
    ordem: { type: 'integer', minimum: 0 },
    descricao: nullable(texto({ maxLength: 500 })),
    motivo: nullable(texto({ maxLength: 2000 })),
    topicos: { type: 'array', maxItems: 20, items: texto({ maxLength: 300 }) },
    areaId: uuid,
    titulo: texto({ maxLength: 200 }),
    url: texto({ maxLength: 2000 }),
    tipo: texto({ maxLength: 50 }),
    nivel: texto({ maxLength: 50 }),
  }),
  Pergunta: objeto({
    id: uuid,
    codigo: nullable(texto({ example: 'DEV-01' })),
    enunciado: texto(),
    ordem: { type: 'integer' },
    ativa: { type: 'boolean' },
    areaId: nullable(uuid),
    peso: { type: 'number', example: 1 },
  }),
  PerguntaInput: objeto(
    {
      enunciado: texto({ maxLength: 500 }),
      ordem: { type: 'integer', minimum: 0 },
      ativa: { type: 'boolean', default: true },
      areaId: nullable(uuid),
      peso: { type: 'number', minimum: 0, maximum: 99.99, description: 'Até 2 casas decimais (padrão 1).' },
    },
    ['enunciado', 'ordem'],
  ),
  PerguntaAtualizar: objeto({
    enunciado: texto({ maxLength: 500 }),
    ordem: { type: 'integer', minimum: 0 },
    ativa: { type: 'boolean' },
    areaId: nullable(uuid),
    peso: { type: 'number' },
  }),
  PerguntaAdmin: objeto({
    id: uuid,
    codigo: nullable(texto({ example: 'DEV-06' })),
    enunciado: texto(),
    ativa: { type: 'boolean' },
    peso: { type: 'number' },
    area: nullable(objeto({ id: uuid, codigo: texto(), nome: texto(), ativa: { type: 'boolean' } })),
    criadoEm: dataHora,
    atualizadoEm: dataHora,
    areaPerguntasAtivas: { type: 'integer', description: 'Só na criação/edição.' },
    areaElegivel: { type: 'boolean', description: 'Área ativa com 5+ perguntas ativas (RN13). Só na criação/edição.' },
  }),
  PerguntaAdminCriar: objeto(
    {
      enunciado: texto({ maxLength: 500, description: 'Afirmação em primeira pessoa.' }),
      areaCodigo: texto({ example: 'DEV' }),
      peso: { type: 'number' },
      ativa: { type: 'boolean', default: true },
    },
    ['enunciado', 'areaCodigo'],
  ),
  PerguntaAdminAtualizar: objeto({
    enunciado: texto({ maxLength: 500 }),
    areaCodigo: texto(),
    peso: { type: 'number' },
    ativa: { type: 'boolean' },
  }),
  Questionario: objeto({
    versao: { type: 'integer', example: 1 },
    total: { type: 'integer', example: 30 },
    escala: {
      type: 'array',
      items: objeto({ valor: { type: 'integer' }, rotulo: texto({ example: 'Quase sempre é verdade' }) }),
    },
    perguntas: {
      type: 'array',
      items: objeto({
        id: uuid,
        ordem: { type: 'integer' },
        enunciado: texto(),
        alternativas: {
          type: 'array',
          items: objeto({ id: uuid, texto: texto(), valor: { type: 'integer', minimum: 0, maximum: 4 } }),
        },
      }),
    },
  }),
  TrilhaResumo: objeto({
    areaId: uuid,
    codigo: nullable(texto()),
    nome: texto(),
    descricao: nullable(texto()),
    totalEtapas: { type: 'integer' },
    etapasConcluidas: { type: 'integer' },
    progresso: { type: 'integer', description: 'Percentual (0-100).' },
    favorita: { type: 'boolean' },
    ultimaAtividadeEm: nullable(dataHora),
  }),
  ListaTrilhas: objeto({
    data: { type: 'array', items: ref('TrilhaResumo') },
    total: { type: 'integer' },
    filtro: texto({ example: 'todos' }),
  }),
  Favorita: objeto({ areaId: uuid, favorita: { type: 'boolean' } }),
  TrilhaDoUsuario: objeto({
    areaId: uuid,
    codigo: nullable(texto()),
    nome: texto(),
    descricao: nullable(texto()),
    favorita: { type: 'boolean' },
    totalEtapas: { type: 'integer' },
    etapasConcluidas: { type: 'integer' },
    progresso: { type: 'integer' },
    proximaEtapaId: nullable(uuid),
    etapas: {
      type: 'array',
      items: objeto({
        id: uuid,
        numero: { type: 'integer' },
        titulo: texto(),
        descricao: nullable(texto()),
        motivo: nullable(texto()),
        topicos: { type: 'array', items: texto() },
        url: texto(),
        tipo: texto(),
        nivel: texto(),
        concluida: { type: 'boolean' },
        concluidaEm: nullable(dataHora),
      }),
    },
  }),
  PerguntaCompleta: {
    allOf: [
      ref('Pergunta'),
      objeto({
        alternativas: { type: 'array', items: ref('AlternativaComPesos') },
      }),
    ],
  },
  Alternativa: objeto({ id: uuid, texto: texto(), valor: nullable({ type: 'integer', minimum: 0, maximum: 4 }), perguntaId: uuid }),
  AlternativaInput: objeto({ texto: texto({ maxLength: 500 }), valor: { type: 'integer', minimum: 0, maximum: 4 } }, ['texto']),
  AlternativaPeso: objeto({
    alternativaId: uuid,
    areaId: uuid,
    peso: { type: 'integer' },
  }),
  AlternativaComPesos: {
    allOf: [
      ref('Alternativa'),
      objeto({ pesos: { type: 'array', items: ref('AlternativaPeso') } }),
    ],
  },
  PesoInput: objeto({ peso: { type: 'integer', minimum: 0, maximum: 100 } }, [
    'peso',
  ]),
  Avaliacao: objeto({
    id: uuid,
    usuarioId: uuid,
    iniciadaEm: dataHora,
    concluidaEm: nullable(dataHora),
    areaResultadoId: nullable(uuid),
    areaResultado: nullable(objeto({ id: uuid, codigo: nullable(texto()), nome: texto() })),
    percentualPrincipal: nullable({ type: 'number', description: 'Só na listagem.' }),
  }),
  AvaliacaoDetalhada: {
    allOf: [
      ref('Avaliacao'),
      objeto({
        areaResultado: nullable(ref('Area')),
        _count: objeto({ respostas: { type: 'integer' } }),
      }),
    ],
  },
  AvaliacaoCriar: objeto({
    usuarioId: { ...uuid, description: 'Somente ADMIN. Padrão: usuário do token.' },
  }),
  AvaliacaoAtualizar: objeto({
    concluidaEm: nullable(dataHora),
    areaResultadoId: nullable(uuid),
  }),
  Resposta: objeto({
    id: uuid,
    avaliacaoId: uuid,
    perguntaId: uuid,
    alternativaId: uuid,
  }),
  RespostaLote: objeto(
    { respostas: { type: 'array', minItems: 1, maxItems: 200, items: ref('RespostaCriar') } },
    ['respostas'],
  ),
  RespostaCriar: objeto({ perguntaId: uuid, alternativaId: uuid }, [
    'perguntaId',
    'alternativaId',
  ]),
  RespostaAtualizar: objeto({ alternativaId: uuid }, ['alternativaId']),
  ResultadoArea: objeto({
    posicao: { type: 'integer' },
    areaId: uuid,
    codigo: texto({ example: 'DEV' }),
    nome: texto(),
    descricao: texto(),
    pontuacao: { type: 'integer', example: 18 },
    pontuacaoMaxima: { type: 'integer', example: 20 },
    percentual: { type: 'number', example: 90 },
    principal: { type: 'boolean' },
    justificativa: texto(),
  }),
  ResultadoResposta: objeto({
    avaliacaoId: uuid,
    concluidaEm: nullable(dataHora),
    areaResultado: nullable(ref('Area')),
    perfilHibrido: { type: 'boolean' },
    perfilEmDescoberta: { type: 'boolean', description: 'Todas as áreas com afinidade de até 40%.' },
    respostasUniformes: { type: 'boolean' },
    justificativa: nullable(texto()),
    areasPrincipais: { type: 'array', items: objeto({ codigo: texto(), nome: texto() }) },
    ranking: { type: 'array', items: ref('ResultadoArea') },
  }),
};

const erro = (descricao: string): Json => ({
  description: descricao,
  content: json(ref('Erro')),
});

export const openApiSpec: Json = {
  openapi: '3.0.3',
  info: {
    title: 'TechPath API',
    version: '1.0.0',
    description: [
      'API REST do TechPath: questionário de afinidade (30 afirmações, 6 áreas de TI) que indica as áreas mais adequadas ao usuário e uma trilha de estudos.',
      '',
      '**Autenticação:** faça `POST /auth/login` (ou `/auth/register`) e envie o `accessToken` no header `Authorization: Bearer <token>`. O token expira (padrão 1 hora).',
      '',
      '**Perfis:** `ADMIN` (acesso total), `EDITOR` (gerencia o catálogo: áreas, trilhas, perguntas, alternativas e pesos) e `USUARIO` (responde ao questionário e vê o próprio resultado).',
      '',
      '**Convenções:** corpos em JSON; listas paginadas com `page` e `limit`, resposta `{ data, meta }`; erros no formato `{ statusCode, message, error }`.',
    ].join('\n'),
  },
  servers: [{ url: '/', description: 'Servidor atual' }],
  tags: [
    'Sistema',
    'Autenticação',
    'Usuários',
    'Áreas',
    'Trilhas',
    'Perguntas',
    'Alternativas',
    'Avaliações',
    'Respostas',
    'Resultados',
    'Gestão de perguntas',
    'Minhas trilhas',
  ].map((name) => ({ name })),
  security: [{ bearerAuth: [] }],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas,
    responses: {
      '400': erro(
        'Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente.',
      ),
      '401': erro('Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login).'),
      '403': erro('Sem permissão: o perfil do usuário não pode executar esta operação.'),
      '404': erro('Recurso não encontrado.'),
      '409': erro(
        'Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação.',
      ),
    },
  },
};
