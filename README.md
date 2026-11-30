# TechPath Backend

API backend do TechPath, construída com [NestJS](https://nestjs.com).

## Tecnologias

- NestJS 12
- TypeScript
- PostgreSQL + [Prisma ORM 7](https://www.prisma.io) (driver adapter `@prisma/adapter-pg`)
- Vitest (testes unitários e e2e)
- oxlint / Prettier

## Pré-requisitos

- Node.js 22+
- npm
- PostgreSQL (via Docker Compose ou instância local)

## Variáveis de ambiente

Copie o arquivo [.env.example](.env.example) para `.env` e ajuste os valores conforme necessário:

```env
PORT=3000

POSTGRES_USER=techpath
POSTGRES_PASSWORD=techpath
POSTGRES_DB=techpath
POSTGRES_PORT=5432

NGINX_PORT=80

# Usada pelo Prisma ao rodar a API fora do Docker
DATABASE_URL=postgres://techpath:techpath@localhost:5432/techpath

# Autenticação do administrador
JWT_SECRET=troque_por_um_segredo
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=troque_esta_senha

# Validade do token dos usuários
JWT_EXPIRES_IN=7d

# IA generativa (Google Gemini) — só no servidor
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODELS=
GEMINI_TIMEOUT_MS=45000
GEMINI_TOTAL_BUDGET_MS=80000
GEMINI_THINKING_LEVEL=
```

| Variável | Obrigatória | Para que serve |
| --- | --- | --- |
| `DATABASE_URL` | sim | Conexão do Prisma com o PostgreSQL |
| `JWT_SECRET` | sim | Assina os tokens de usuário e admin |
| `JWT_EXPIRES_IN` | não (padrão `7d`) | Validade do token do usuário; depois disso o app pede login de novo |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | para o painel | Login do administrador (`POST /auth/login`) |
| `GEMINI_API_KEY` | não | Chave do Google AI Studio. Sem ela, `POST /avaliacoes/:id/trilha-ia` responde 503 e o app usa a trilha padrão |
| `GEMINI_MODEL` | não | Modelo do Gemini (padrão `gemini-3.8-flash`; o `gemini-2.5-flash` não aceita mais novos usuários) |
| `GEMINI_FALLBACK_MODELS` | não | Modelos reserva, separados por vírgula. Em 429/500/503, tempo esgotado ou falha de rede a API repete o modelo uma vez; se continuar falhando, ou em 404, tenta o próximo da lista |
| `GEMINI_TIMEOUT_MS` | não (padrão `45000`) | Tempo máximo de cada chamada ao Gemini |
| `GEMINI_TOTAL_BUDGET_MS` | não (padrão `80000`) | Tempo total de todas as tentativas e modelos (máx. 95000; o app espera até 100 s) |
| `GEMINI_THINKING_LEVEL` | não | Envia `thinkingConfig.thinkingLevel` (ex.: `low`) para respostas mais rápidas. Se o modelo recusar (400), deixe vazio |

> Nenhuma chave vai para o repositório: `.env` está no `.gitignore`. Em produção, defina as variáveis no servidor.

No Docker Compose a `DATABASE_URL` é montada automaticamente (aponta para o serviço `postgres`).

## Banco de dados (Prisma)

O schema fica em [prisma/schema.prisma](prisma/schema.prisma) e segue a *Especificação do Questionário de Afinidade*: `usuarios`, `areas`, `perguntas`, `opcoes_resposta`, `avaliacoes`, `avaliacao_perguntas`, `respostas`, `resultado_area`, além de `trilhas_ia` (trilha gerada pela IA) e `trilhas_conteudo`. Diagrama ER e decisões em [docs/modelagem-banco.md](docs/modelagem-banco.md); regras de acesso em [docs/regras-de-acesso.md](docs/regras-de-acesso.md).

Ao subir, a API faz a **carga inicial idempotente** (6 áreas, 5 opções, 30 perguntas) e cria o índice parcial que garante uma única avaliação em andamento por usuário (`src/questionnaire/questionnaire-seed.service.ts`).

> **Atualizando um banco criado com o schema antigo** (tabelas `alternativas`/`alternativa_peso`): as tabelas do questionário mudaram de formato e o `prisma db push` pede confirmação. Como elas não tinham dados em uso (os usuários ficavam em memória), rode uma vez `npx prisma db push --accept-data-loss` (ou, no Docker local, `docker compose down -v` para recriar o volume).

**Com Docker Compose** (`docker-compose up --build`) as tabelas são criadas automaticamente: o container gera o Prisma Client, executa `prisma db push` e só depois inicia a API.

**Sem Docker**, com o Postgres no ar e a `DATABASE_URL` definida:

```bash
npm run db:setup   # prisma generate + prisma db push (cria as tabelas)
```

| Comando | Descrição |
| --- | --- |
| `npm run prisma:generate` | Gera o Prisma Client em `src/generated/prisma` (ignorado pelo git) |
| `npm run db:push` | Cria/atualiza as tabelas a partir do schema |
| `npm run db:setup` | `prisma:generate` + `db:push` |

## Endpoints

Todos, exceto cadastro/login, exigem `Authorization: Bearer <token>` de **usuário**.

| Método e rota | O que faz |
| --- | --- |
| `POST /users/register` · `POST /users/login` | Cadastro e login → `{ accessToken, user }` |
| `GET /users/me` · `PATCH /users/me` · `DELETE /users/me` | Ler, editar (nome, e-mail, senha com `currentPassword`) e excluir a própria conta |
| `GET /questionario/opcoes` | As 5 opções da escala, sem o valor |
| `POST /avaliacoes` | Inicia (201) ou retoma (200) a avaliação em andamento |
| `GET /avaliacoes/em-andamento` | `{ avaliacao }` em andamento ou `null` |
| `GET /avaliacoes/:id` | Perguntas na ordem sorteada (sem área/peso) e respostas dadas |
| `PUT /avaliacoes/:id/respostas` | Salva respostas (upsert): `{ respostas: [{ perguntaId, opcaoId }] }` |
| `POST /avaliacoes/:id/finalizar` | Valida 100% (422 com `faltam`), calcula e grava |
| `GET /avaliacoes/:id/resultado` | Ranking completo, avisos de híbrido/descoberta/uniforme |
| `GET /avaliacoes` | Histórico de avaliações concluídas (mais recente primeiro) |
| `DELETE /avaliacoes/:id` | Exclui uma avaliação do próprio usuário |
| `GET/POST/DELETE /avaliacoes/:id/trilha-ia` | Lê, gera/regenera (Gemini) e apaga a trilha personalizada |
| `POST /auth/login` | Login do administrador |

Erros seguem a especificação: 401 sem token, 404 para avaliação de outro usuário ou inexistente, 400 pergunta/opção inválida, 409 avaliação concluída, 422 respostas faltando, 503/502 quando a IA está indisponível ou responde fora do formato.

## Como rodar localmente

1. Instalar as dependências:

```bash
npm install
```

2. Ter um Postgres disponível (local ou via `docker-compose up postgres`) e configurar a `DATABASE_URL`.

3. Criar as tabelas e gerar o client:

```bash
npm run db:setup
```

4. Rodar em modo desenvolvimento (watch):

```bash
npm run start:dev
```

A API fica disponível em [http://localhost:3000](http://localhost:3000).

## Scripts disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run start` | Inicia a aplicação |
| `npm run start:dev` | Inicia em modo desenvolvimento (watch) |
| `npm run start:prod` | Inicia a partir do build (`dist/main`) |
| `npm run build` | Compila o projeto |
| `npm run lint` | Executa o oxlint |
| `npm run format` | Formata o código com Prettier |
| `npm run test` | Executa os testes unitários (Vitest) |
| `npm run test:watch` | Executa os testes em modo watch |
| `npm run test:cov` | Executa os testes com cobertura |
| `npm run test:e2e` | Executa os testes e2e |

## Rodando com Docker Compose (backend + Postgres)

O backend possui seu próprio [docker-compose.yml](docker-compose.yml), que sobe a API em modo desenvolvimento junto com o Postgres:

```bash
docker-compose up --build
```

- API: [http://localhost:3000](http://localhost:3000) (porta configurável via `PORT`)
- Postgres: `localhost:5432` (porta configurável via `POSTGRES_PORT`)

## Rodando o projeto completo (frontend + backend + Postgres + Nginx)

Na raiz do repositório (`TechPath/`) existe um `docker-compose.yml` que orquestra todos os serviços do projeto (frontend, backend, Postgres e Nginx).

```bash
cd ..
docker-compose up --build
```

Após subir os containers, a aplicação fica disponível via Nginx em [http://localhost](http://localhost) (porta configurável pela variável `NGINX_PORT`).
