# Documentação da API REST — TechPath

> Gerada a partir da especificação OpenAPI (`src/docs/openapi.ts`). Com a API rodando, a versão interativa (Swagger UI, com botão **Authorize** para colar o token) fica em **`/docs`** e o JSON em **`/openapi.json`**.

## 1. Visão geral

- **Base URL:** `http://localhost:3000` (ou `http://localhost/` via Nginx do projeto completo).
- **Formato:** JSON (`Content-Type: application/json`) em requisições e respostas.
- **Identificadores:** UUID.
- **Tecnologias:** NestJS 12, Prisma 7, PostgreSQL, JWT.

### Princípios REST adotados

| Princípio | Como foi aplicado |
|---|---|
| Recursos como substantivos no plural | `/usuarios`, `/areas`, `/perguntas`, `/avaliacoes`... |
| Verbos HTTP com semântica correta | `GET` lê, `POST` cria, `PATCH` atualiza parcialmente, `PUT` define um vínculo idempotente (peso N:N), `DELETE` remove |
| Códigos de status adequados | `201` na criação, `204` sem corpo na remoção, `400/401/403/404/409` nos erros |
| Relacionamentos como sub-recursos | `/areas/{id}/trilhas`, `/perguntas/{id}/alternativas`, `/avaliacoes/{id}/respostas`, `/alternativas/{id}/pesos/{areaId}` |
| Sem estado (stateless) | Toda requisição leva o token JWT; o servidor não guarda sessão |
| Paginação e filtros na query string | `?page=1&limit=20`, `?areaId=...`, `?ativa=true` |
| Formato de erro uniforme | `{ "statusCode", "message", "error" }` |
| Dados sensíveis protegidos | O hash da senha nunca é devolvido |

## 2. Autenticação e autorização

1. Cadastre-se (`POST /auth/register`) ou entre (`POST /auth/login`). A resposta traz o `accessToken` (JWT, HS256) e `expiresIn` em segundos (padrão 3600; configure com `JWT_EXPIRES_IN_SECONDS`).
2. Envie o token em **todas** as demais rotas:

```http
Authorization: Bearer <accessToken>
```

3. O token carrega `sub` (id do usuário), `email` e `perfil`. Token ausente, inválido ou expirado → **401**.
4. Dois **middlewares** globais protegem a API (`src/middleware/`): `AutenticacaoMiddleware` (valida o token JWT → **401**) e `AutorizacaoMiddleware` (confere perfil, dono do recurso e regras de campo → **403/404**). Todas as regras ficam numa tabela única, `src/middleware/regras-acesso.ts`; rota que não está na tabela é negada (**404**).
5. Regra de dono do recurso (no `AutorizacaoMiddleware`): `USUARIO` só acessa as próprias avaliações/respostas; para as de outros a resposta é **404** (não revela que existem). Dados de outro usuário (`/usuarios/{id}`) → **403**.
6. O usuário **ADMIN** é criado na inicialização a partir de `ADMIN_EMAIL` e `ADMIN_PASSWORD` (`.env`).

### Matriz de permissões

| Recurso | ADMIN | EDITOR | USUARIO |
|---|:-:|:-:|:-:|
| Cadastro/login (`/auth/*`) | público | público | público |
| Usuários — listar / criar | ✅ | ❌ | ❌ |
| Usuários — ler / editar / remover | ✅ qualquer | só o próprio | só o próprio |
| Alterar `perfil` de usuário | ✅ | ❌ | ❌ |
| Áreas, trilhas, perguntas, alternativas, pesos — ler | ✅ | ✅ | ✅ (perguntas só ativas) |
| Áreas, trilhas, perguntas, alternativas, pesos — criar/editar/remover | ✅ | ✅ | ❌ |
| Avaliações, respostas e resultados | ✅ todas | ❌ | só as próprias |
| `PATCH /avaliacoes/{id}` (correção administrativa) | ✅ | ❌ | ❌ |

> A interface web (Next.js, pasta `frontend/`) consome esta mesma API: todas as permissões são decididas aqui, pelos middlewares. O front apenas esconde o que o perfil não pode usar.

## 3. Convenções

### Paginação

Listas aceitam `page` (≥ 1, padrão 1) e `limit` (1–100, padrão 20) e respondem:

```json
{
  "data": [ ... ],
  "meta": { "page": 1, "limit": 20, "total": 100, "totalPages": 5 }
}
```

### Formato de erro

```json
{ "statusCode": 400, "message": ["email deve ser um e-mail válido."], "error": "Bad Request" }
```

`message` é um texto ou uma lista de textos (erros de validação).

### Códigos de retorno

| Código | Significado | Quando ocorre |
|---|---|---|
| 200 OK | Sucesso | Leituras, atualizações, login |
| 201 Created | Recurso criado | `POST` de criação |
| 204 No Content | Sucesso sem corpo | `DELETE` |
| 400 Bad Request | Requisição inválida | Campo ausente/incorreto, UUID inválido, `page`/`limit` inválidos, referência inexistente no corpo |
| 401 Unauthorized | Não autenticado | Token ausente/inválido/expirado; credenciais erradas no login |
| 403 Forbidden | Sem permissão | Perfil não permitido ou tentativa de acessar dados de outro usuário |
| 404 Not Found | Não encontrado | Recurso inexistente (ou de outro usuário, em avaliações/respostas) |
| 409 Conflict | Conflito | E-mail duplicado, resposta repetida, remoção bloqueada por relacionamento, avaliação já concluída, perguntas sem resposta |
| 500 Internal Server Error | Erro inesperado | Sem detalhes internos na resposta |

## 4. Modelos

**Usuario**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `id` | uuid | — |  |
| `nome` | string | — |  |
| `email` | email | — |  |
| `dataNascimento` | date-time (ou null) | — |  |
| `perfil` | ADMIN \| EDITOR \| USUARIO | — |  |
| `criadoEm` | date-time | — |  |

**CadastroInput**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `nome` | string | sim | máx. 120 caracteres |
| `email` | email | sim |  |
| `senha` | password | sim | mín. 6 caracteres, máx. 72 caracteres |
| `dataNascimento` | date | não |  |

**LoginInput**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `email` | email | sim |  |
| `senha` | password | sim |  |

**TokenResposta**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `accessToken` | string | — |  |
| `tokenType` | string | — |  |
| `expiresIn` | integer | — |  |
| `usuario` | Usuario | — |  |

**UsuarioCriar**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `nome` | string | sim | máx. 120 caracteres |
| `email` | email | sim |  |
| `senha` | password | sim | mín. 6 caracteres, máx. 72 caracteres |
| `dataNascimento` | date | não |  |
| `perfil` | ADMIN \| EDITOR \| USUARIO | não |  |

**UsuarioAtualizar**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `nome` | string | não | máx. 120 caracteres |
| `email` | email | não |  |
| `senha` | password | não | mín. 6 caracteres, máx. 72 caracteres |
| `dataNascimento` | date (ou null) | não |  |
| `perfil` | ADMIN \| EDITOR \| USUARIO | não |  |

**Area**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `id` | uuid | — |  |
| `nome` | string | — |  |
| `descricao` | string (ou null) | — |  |
| `icone` | string (ou null) | — |  |

**AreaInput**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `nome` | string | sim | máx. 100 caracteres |
| `descricao` | string (ou null) | não |  |
| `icone` | string (ou null) | não |  |

**Trilha**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `id` | uuid | — |  |
| `areaId` | uuid | — |  |
| `titulo` | string | — |  |
| `url` | string | — |  |
| `tipo` | string | — |  |
| `nivel` | string | — |  |

**TrilhaInput**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `areaId` | uuid | sim |  |
| `titulo` | string | sim | máx. 200 caracteres |
| `url` | string | sim | máx. 2000 caracteres |
| `tipo` | string | sim | máx. 50 caracteres |
| `nivel` | string | sim | máx. 50 caracteres |

**Pergunta**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `id` | uuid | — |  |
| `enunciado` | string | — |  |
| `ordem` | integer | — |  |
| `ativa` | boolean | — |  |

**PerguntaInput**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `enunciado` | string | sim | máx. 500 caracteres |
| `ordem` | integer | sim | mín. 0 |
| `ativa` | boolean | não |  |

**Alternativa**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `id` | uuid | — |  |
| `texto` | string | — |  |
| `perguntaId` | uuid | — |  |

**AlternativaInput**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `texto` | string | sim | máx. 500 caracteres |

**AlternativaPeso**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `alternativaId` | uuid | — |  |
| `areaId` | uuid | — |  |
| `peso` | integer | — |  |

**PesoInput**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `peso` | integer | sim | mín. 0, máx. 100 |

**Avaliacao**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `id` | uuid | — |  |
| `usuarioId` | uuid | — |  |
| `iniciadaEm` | date-time | — |  |
| `concluidaEm` | date-time (ou null) | — |  |
| `areaResultadoId` | uuid (ou null) | — |  |

**AvaliacaoCriar**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `usuarioId` | uuid | não |  |

**AvaliacaoAtualizar**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `concluidaEm` | date-time (ou null) | não |  |
| `areaResultadoId` | uuid (ou null) | não |  |

**Resposta**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `id` | uuid | — |  |
| `avaliacaoId` | uuid | — |  |
| `perguntaId` | uuid | — |  |
| `alternativaId` | uuid | — |  |

**RespostaCriar**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `perguntaId` | uuid | sim |  |
| `alternativaId` | uuid | sim |  |

**RespostaAtualizar**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `alternativaId` | uuid | sim |  |

**ResultadoArea**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `avaliacaoId` | uuid | — |  |
| `areaId` | uuid | — |  |
| `pontuacao` | integer | — |  |
| `percentual` | number | — |  |
| `area` | Area | — |  |

**ResultadoResposta**

| Campo | Tipo | Obrigatório | Observação |
|---|---|:-:|---|
| `avaliacaoId` | uuid | — |  |
| `concluidaEm` | date-time (ou null) | — |  |
| `areaResultado` | Area | — |  |
| `ranking` | lista de ResultadoArea | — |  |

Em `*Atualizar` (PATCH) todos os campos são opcionais, mas ao menos um deve ser enviado.

## 5. Endpoints

### Sistema

#### `GET /` — Verifica se a API está no ar

Rota pública (não exige token).

| Código | Descrição |
|---|---|
| 200 | API em funcionamento. |

### Autenticação

#### `POST /auth/register` — Cadastra um novo usuário

Cria um usuário com perfil USUARIO e já devolve o token de acesso.

Rota pública (não exige token).

**Corpo:** `CadastroInput`

```json
{
  "nome": "Maria Silva",
  "email": "maria@example.com",
  "senha": "minhasenha123"
}
```

| Código | Descrição |
|---|---|
| 201 | Usuário criado. Corpo: `TokenResposta`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `POST /auth/login` — Autentica um usuário e devolve o token JWT

Envie o token nas demais rotas no header `Authorization: Bearer <accessToken>`.

Rota pública (não exige token).

**Corpo:** `LoginInput`

```json
{
  "email": "maria@example.com",
  "senha": "minhasenha123"
}
```

| Código | Descrição |
|---|---|
| 200 | Autenticado. Corpo: `TokenResposta`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |

#### `GET /auth/me` — Dados do usuário dono do token

Qualquer usuário autenticado.

| Código | Descrição |
|---|---|
| 200 | Usuário autenticado. Corpo: `Usuario`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |

### Usuários

#### `GET /usuarios` — Lista usuários (paginado)

Perfis permitidos: ADMIN.

| Parâmetro | Local | Descrição |
|---|---|---|
| `page` | query | Número da página (começa em 1). |
| `limit` | query | Itens por página (máximo 100). |

| Código | Descrição |
|---|---|
| 200 | Página de usuários. Corpo: `{ data: Usuario[], meta }`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |

#### `POST /usuarios` — Cria um usuário definindo o perfil

Perfis permitidos: ADMIN.

**Corpo:** `UsuarioCriar`

```json
{
  "nome": "Carlos Editor",
  "email": "carlos@example.com",
  "senha": "senha-forte",
  "perfil": "EDITOR"
}
```

| Código | Descrição |
|---|---|
| 201 | Usuário criado. Corpo: `Usuario`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `GET /usuarios/{id}` — Busca um usuário

Qualquer usuário autenticado.

Um USUARIO ou EDITOR só pode consultar os próprios dados.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Usuário encontrado. Corpo: `Usuario`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `PATCH /usuarios/{id}` — Atualiza parcialmente um usuário

Qualquer usuário autenticado.

Um USUARIO ou EDITOR só pode alterar os próprios dados e não pode alterar o campo `perfil` (somente ADMIN).

Para alterar a senha, envie `senhaAtual` e `senha`. A senha atual precisa estar correta e a nova precisa ser diferente.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `UsuarioAtualizar`

```json
{
  "nome": "Novo Nome"
}
```

| Código | Descrição |
|---|---|
| 200 | Usuário atualizado. Corpo: `Usuario`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `DELETE /usuarios/{id}` — Remove um usuário

Remove também as avaliações do usuário (cascata).

Qualquer usuário autenticado.

Um USUARIO ou EDITOR só pode remover a própria conta.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removido. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

### Áreas

#### `GET /areas` — Lista áreas (paginado)

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `page` | query | Número da página (começa em 1). |
| `limit` | query | Itens por página (máximo 100). |

| Código | Descrição |
|---|---|
| 200 | Página de áreas. Corpo: `{ data: Area[], meta }`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |

#### `POST /areas` — Cria uma área

Perfis permitidos: ADMIN, EDITOR.

**Corpo:** `AreaInput`

```json
{
  "nome": "QA",
  "descricao": "Garantia de qualidade",
  "icone": "bug"
}
```

| Código | Descrição |
|---|---|
| 201 | Área criada. Corpo: `Area`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |

#### `GET /areas/{id}` — Busca uma área

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Área. Corpo: `Area`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 404 | Recurso não encontrado. |

#### `PATCH /areas/{id}` — Atualiza parcialmente uma área

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `AreaAtualizar`

```json
{
  "descricao": "Nova descrição"
}
```

| Código | Descrição |
|---|---|
| 200 | Área atualizada. Corpo: `Area`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `DELETE /areas/{id}` — Remove uma área

Remove também trilhas, pesos e resultados da área (cascata). Retorna 409 se a área for a área vencedora de alguma avaliação.

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removida. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `GET /areas/{id}/trilhas` — Lista as trilhas de conteúdo de uma área (1:N)

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |
| `page` | query | Número da página (começa em 1). |
| `limit` | query | Itens por página (máximo 100). |

| Código | Descrição |
|---|---|
| 200 | Página de trilhas da área. Corpo: `{ data: Trilha[], meta }`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 404 | Recurso não encontrado. |

### Trilhas

#### `GET /trilhas` — Lista trilhas de conteúdo (paginado, com filtros)

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `areaId` | query | Filtra por área. |
| `tipo` | query | Filtra por tipo (curso, vídeo, artigo...). |
| `nivel` | query | Filtra por nível (basico, intermediario...). |
| `page` | query | Número da página (começa em 1). |
| `limit` | query | Itens por página (máximo 100). |

| Código | Descrição |
|---|---|
| 200 | Página de trilhas. Corpo: `{ data: Trilha[], meta }`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |

#### `POST /trilhas` — Cria uma trilha de conteúdo

Perfis permitidos: ADMIN, EDITOR.

**Corpo:** `TrilhaInput`

```json
{
  "areaId": "3f2c1d9e-8a47-4b6e-9c55-0d1e2f3a4b5c",
  "titulo": "Introdução ao Docker",
  "url": "https://example.com/docker",
  "tipo": "curso",
  "nivel": "basico"
}
```

| Código | Descrição |
|---|---|
| 201 | Trilha criada. Corpo: `Trilha`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |

#### `GET /trilhas/{id}` — Busca uma trilha

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Trilha. Corpo: `Trilha`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 404 | Recurso não encontrado. |

#### `PATCH /trilhas/{id}` — Atualiza parcialmente uma trilha

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `TrilhaAtualizar`

```json
{
  "nivel": "intermediario"
}
```

| Código | Descrição |
|---|---|
| 200 | Trilha atualizada. Corpo: `Trilha`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `DELETE /trilhas/{id}` — Remove uma trilha

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removida. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

### Perguntas

#### `GET /perguntas` — Lista perguntas ordenadas (paginado)

O perfil USUARIO enxerga somente perguntas ativas. Para ADMIN/EDITOR o filtro `ativa` é opcional.

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `ativa` | query | Filtra por ativa (true/false). Só ADMIN/EDITOR. |
| `comAlternativas` | query | Se true, inclui as alternativas e seus pesos em cada pergunta. |
| `page` | query | Número da página (começa em 1). |
| `limit` | query | Itens por página (máximo 100). |

| Código | Descrição |
|---|---|
| 200 | Página de perguntas. Corpo: `{ data: Pergunta[], meta }`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |

#### `POST /perguntas` — Cria uma pergunta

Perfis permitidos: ADMIN, EDITOR.

**Corpo:** `PerguntaInput`

```json
{
  "enunciado": "Qual atividade você prefere?",
  "ordem": 21
}
```

| Código | Descrição |
|---|---|
| 201 | Pergunta criada. Corpo: `Pergunta`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |

#### `GET /perguntas/{id}` — Busca uma pergunta com alternativas e pesos

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Pergunta. Corpo: `PerguntaCompleta`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 404 | Recurso não encontrado. |

#### `PATCH /perguntas/{id}` — Atualiza parcialmente uma pergunta

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `PerguntaAtualizar`

```json
{
  "ativa": false
}
```

| Código | Descrição |
|---|---|
| 200 | Pergunta atualizada. Corpo: `Pergunta`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `DELETE /perguntas/{id}` — Remove uma pergunta

Remove também as alternativas (cascata). Retorna 409 se a pergunta já foi respondida em alguma avaliação; nesse caso use `ativa: false`.

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removida. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `GET /perguntas/{id}/alternativas` — Lista as alternativas de uma pergunta (1:N)

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Alternativas com seus pesos. Corpo: lista de `AlternativaComPesos`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 404 | Recurso não encontrado. |

#### `POST /perguntas/{id}/alternativas` — Cria uma alternativa para a pergunta

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `AlternativaInput`

```json
{
  "texto": "Automatizar o processo de entrega"
}
```

| Código | Descrição |
|---|---|
| 201 | Alternativa criada. Corpo: `Alternativa`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

### Alternativas

#### `GET /alternativas` — Lista alternativas (paginado)

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `perguntaId` | query | Filtra por pergunta. |
| `page` | query | Número da página (começa em 1). |
| `limit` | query | Itens por página (máximo 100). |

| Código | Descrição |
|---|---|
| 200 | Página de alternativas. Corpo: `{ data: AlternativaComPesos[], meta }`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |

#### `GET /alternativas/{id}` — Busca uma alternativa com seus pesos

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Alternativa. Corpo: `AlternativaComPesos`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 404 | Recurso não encontrado. |

#### `PATCH /alternativas/{id}` — Altera o texto de uma alternativa

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `AlternativaInput`

```json
{
  "texto": "Novo texto"
}
```

| Código | Descrição |
|---|---|
| 200 | Alternativa atualizada. Corpo: `Alternativa`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `DELETE /alternativas/{id}` — Remove uma alternativa

Remove também seus pesos. Retorna 409 se a alternativa já foi escolhida em alguma resposta.

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removida. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `GET /alternativas/{id}/pesos` — Lista os pesos da alternativa por área (N:N)

Qualquer usuário autenticado.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Pesos da alternativa. Corpo: lista de `AlternativaPeso`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 404 | Recurso não encontrado. |

#### `PUT /alternativas/{id}/pesos/{areaId}` — Define (cria ou substitui) o peso da alternativa para a área

Relacionamento N:N entre Alternativa e Área. A operação é idempotente.

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |
| `areaId` | caminho | Identificador da área (UUID). |

**Corpo:** `PesoInput`

```json
{
  "peso": 3
}
```

| Código | Descrição |
|---|---|
| 200 | Peso gravado. Corpo: `AlternativaPeso`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `DELETE /alternativas/{id}/pesos/{areaId}` — Remove o vínculo entre a alternativa e a área

Perfis permitidos: ADMIN, EDITOR.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |
| `areaId` | caminho | Identificador da área (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removido. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

### Avaliações

#### `GET /avaliacoes` — Lista avaliações (paginado)

Perfis permitidos: ADMIN, USUARIO.

USUARIO vê apenas as próprias avaliações. ADMIN vê todas e pode filtrar por `usuarioId`.

| Parâmetro | Local | Descrição |
|---|---|---|
| `usuarioId` | query | Filtra por usuário (somente ADMIN). |
| `page` | query | Número da página (começa em 1). |
| `limit` | query | Itens por página (máximo 100). |

| Código | Descrição |
|---|---|
| 200 | Página de avaliações. Corpo: `{ data: Avaliacao[], meta }`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |

#### `POST /avaliacoes` — Inicia uma avaliação

Cria a avaliação para o usuário do token. ADMIN pode informar `usuarioId` para criá-la em nome de outro usuário.

Perfis permitidos: ADMIN, USUARIO.

**Corpo:** `AvaliacaoCriar`

```json
{}
```

| Código | Descrição |
|---|---|
| 201 | Avaliação iniciada. Corpo: `Avaliacao`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |

#### `GET /avaliacoes/{id}` — Busca uma avaliação

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa as próprias avaliações; para as de outros usuários a resposta é 404.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Avaliação, com a área resultado e a contagem de respostas. Corpo: `AvaliacaoDetalhada`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `PATCH /avaliacoes/{id}` — Corrige campos da avaliação (uso administrativo)

Perfis permitidos: ADMIN.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `AvaliacaoAtualizar`

```json
{
  "concluidaEm": null,
  "areaResultadoId": null
}
```

| Código | Descrição |
|---|---|
| 200 | Avaliação atualizada. Corpo: `Avaliacao`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `DELETE /avaliacoes/{id}` — Remove uma avaliação

Remove também respostas e resultados (cascata).

Perfis permitidos: ADMIN, USUARIO.

USUARIO só remove as próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removida. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

### Respostas

#### `GET /avaliacoes/{id}/respostas` — Lista as respostas da avaliação (1:N)

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa as próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Respostas com pergunta e alternativa. Corpo: lista de `Resposta`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `PUT /avaliacoes/{id}/respostas` — Salva várias respostas de uma vez

Cria as respostas novas e troca a alternativa das já existentes (upsert por pergunta), em uma única transação. Cada alternativa precisa pertencer à sua pergunta e a pergunta precisa estar ativa.

Perfis permitidos: ADMIN, USUARIO. USUARIO só acessa as próprias avaliações.

Corpo (`RespostaLote`):

```json
{ "respostas": [ { "perguntaId": "<uuid>", "alternativaId": "<uuid>" } ] }
```

| Código | Descrição |
|---|---|
| 200 | Todas as respostas da avaliação após o salvamento. |
| 400 | Lista vazia/inválida, pergunta inativa ou alternativa que não pertence à pergunta. |
| 401 | Não autenticado: token ausente, inválido ou expirado. |
| 403 | Sem permissão para este perfil. |
| 404 | Avaliação não encontrada. |
| 409 | A avaliação já foi concluída. |

#### `POST /avaliacoes/{id}/respostas` — Registra a resposta a uma pergunta

A alternativa precisa pertencer à pergunta. Cada pergunta só pode ser respondida uma vez por avaliação (409 se repetir; use PATCH /respostas/{id}). Retorna 409 se a avaliação já foi concluída.

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa as próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `RespostaCriar`

```json
{
  "perguntaId": "3f2c1d9e-8a47-4b6e-9c55-0d1e2f3a4b5c",
  "alternativaId": "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d"
}
```

| Código | Descrição |
|---|---|
| 201 | Resposta registrada. Corpo: `Resposta`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `GET /respostas/{id}` — Busca uma resposta

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa respostas das próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Resposta. Corpo: `Resposta`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `PATCH /respostas/{id}` — Troca a alternativa escolhida

A nova alternativa precisa pertencer à mesma pergunta. Retorna 409 se a avaliação já foi concluída.

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa respostas das próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

**Corpo:** `RespostaAtualizar`

```json
{
  "alternativaId": "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d"
}
```

| Código | Descrição |
|---|---|
| 200 | Resposta atualizada. Corpo: `Resposta`. |
| 400 | Requisição inválida: campo ausente/incorreto, parâmetro de consulta inválido ou referência inexistente. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `DELETE /respostas/{id}` — Remove uma resposta

Retorna 409 se a avaliação já foi concluída.

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa respostas das próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Removida. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

### Resultados

#### `POST /avaliacoes/{id}/resultados` — Calcula (ou recalcula) o resultado da avaliação

Soma os pesos das alternativas escolhidas por área, grava o ranking (tabela resultado_area), define a área vencedora e marca a avaliação como concluída. Retorna 409 se ainda houver perguntas ativas sem resposta. Chamar novamente recalcula o resultado.

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa as próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 201 | Resultado calculado. Corpo: `ResultadoResposta`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: registro duplicado, violação de relacionamento ou estado que não permite a operação. |

#### `PUT /avaliacoes/{id}/resultados` — Recalcula o resultado da avaliação (Update de resultado_area)

Refaz o ranking com as respostas atuais, substituindo o resultado anterior. Retorna 409 se ainda houver perguntas ativas sem resposta.

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa as próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Resultado recalculado. Corpo: `ResultadoResposta`. |
| 401 | Não autenticado: token ausente, inválido ou expirado. |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |
| 409 | Conflito: ainda há perguntas ativas sem resposta. |

#### `GET /avaliacoes/{id}/resultados` — Consulta o ranking de áreas da avaliação

Se o resultado ainda não foi calculado, `ranking` vem vazio e `concluidaEm` nulo.

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa as próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 200 | Ranking de áreas. Corpo: `ResultadoResposta`. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |

#### `DELETE /avaliacoes/{id}/resultados` — Apaga o resultado e reabre a avaliação

Remove o ranking, limpa `concluidaEm` e `areaResultadoId`, permitindo alterar respostas e recalcular.

Perfis permitidos: ADMIN, USUARIO.

USUARIO só acessa as próprias avaliações.

| Parâmetro | Local | Descrição |
|---|---|---|
| `id` | caminho | Identificador (UUID). |

| Código | Descrição |
|---|---|
| 204 | Resultado removido. |
| 401 | Não autenticado: token ausente, inválido ou expirado (ou credenciais inválidas no login). |
| 403 | Sem permissão: o perfil do usuário não pode executar esta operação. |
| 404 | Recurso não encontrado. |


### Questionário, relatório e gestão de perguntas

#### `GET /avaliacoes/questionario` — Questionário v1 (USUARIO e ADMIN)

Devolve 30 afirmações (5 por área, intercaladas) sem expor área nem peso. Escala Likert 0–4. **409** se alguma área não tiver 5 perguntas ativas (RN13).

```json
{ "versao": 1, "total": 30,
  "escala": [{ "valor": 0, "rotulo": "Nunca é verdade" }],
  "perguntas": [{ "id": "uuid", "ordem": 1, "enunciado": "…", "alternativas": [{ "id": "uuid", "texto": "Sempre é verdade", "valor": 4 }] }] }
```

#### `GET /avaliacoes/{id}/relatorio` — Relatório em PDF (dono ou ADMIN)

`200 application/pdf`. **409** se a avaliação não estiver concluída.

#### `POST /avaliacoes/{id}/resultados` / `GET /avaliacoes/{id}/resultados`

Retornam `areaResultado`, `perfilHibrido`, `perfilEmDescoberta`, `respostasUniformes`, `justificativa`, `areasPrincipais` e `ranking[]` (`posicao`, `areaId`, `codigo`, `nome`, `pontuacao`, `pontuacaoMaxima`, `percentual`, `principal`, `justificativa`).

#### `/admin/perguntas` — Gestão de perguntas (ADMIN, EDITOR)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/admin/perguntas` | Lista perguntas com área e alternativas |
| POST | `/admin/perguntas` | Cria pergunta já com as 5 alternativas (valores 0–4) e pesos |
| GET | `/admin/perguntas/{id}` | Detalhe |
| PATCH | `/admin/perguntas/{id}` | Edita enunciado, `ativa`, `peso`, área (move os pesos) |

`DELETE /perguntas/{id}` devolve **409** se a pergunta já tem respostas (RN12): desative-a.

### Minhas trilhas (qualquer usuário autenticado)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/minhas-trilhas?filtro=todos\|favoritos\|recentes` | Trilhas por área com progresso (`recentes` = últimos 30 dias) |
| GET | `/minhas-trilhas/{areaId}` | Etapas da área com `concluida` |
| PUT / DELETE | `/minhas-trilhas/{areaId}/favorita` | Marca / desmarca a trilha como favorita (**N:N** usuário ↔ área, `trilha_favorita`) |
| PUT / DELETE | `/trilhas/{id}/progresso` | Conclui / reabre uma etapa (**N:N** usuário ↔ etapa, `progresso_trilha`) |

Campos novos: `Area` (`codigo`, `ativa`, `ordem`), `Pergunta` (`codigo`, `areaId`, `peso`), `Alternativa` (`valor`), `Trilha` (`ordem`, `descricao`, `motivo`, `topicos[]`). Os exemplos completos estão no Swagger (`/docs`).

## 6. Exemplo de uso (curl)

```bash
# 1) login
curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"maria@example.com","senha":"minhasenha123"}'

# 2) usar o token
curl -s http://localhost:3000/perguntas?comAlternativas=true \
  -H "Authorization: Bearer $TOKEN"

# 3) iniciar avaliação e responder
curl -s -X POST http://localhost:3000/avaliacoes -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}'
curl -s -X POST http://localhost:3000/avaliacoes/$AVALIACAO_ID/respostas \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"perguntaId":"...","alternativaId":"..."}'

# 4) calcular o resultado
curl -s -X POST http://localhost:3000/avaliacoes/$AVALIACAO_ID/resultados -H "Authorization: Bearer $TOKEN"
```
