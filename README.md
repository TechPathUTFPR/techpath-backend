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

# Autenticação
JWT_SECRET=troque_por_um_segredo
JWT_EXPIRES_IN_SECONDS=3600     # validade do token (padrão: 1 hora)
ADMIN_EMAIL=admin@example.com   # o ADMIN é criado/garantido na inicialização
ADMIN_PASSWORD=troque_esta_senha
SEED_CATALOGO=true              # carrega áreas/perguntas iniciais se o banco estiver vazio
```

No Docker Compose a `DATABASE_URL` é montada automaticamente (aponta para o serviço `postgres`).

## Banco de dados (Prisma)

O schema fica em [prisma/schema.prisma](prisma/schema.prisma) (11 tabelas + enum `Perfil`) e a conexão em [prisma.config.ts](prisma.config.ts).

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

## Rodando o projeto completo (frontend + backend + Postgres)

Na raiz do repositório (`techpath/`, com `backend/` e `frontend/` lado a lado) existe um `docker-compose.yml` que sobe Postgres, API e front.

```bash
cp backend/.env.example backend/.env
docker-compose up --build
```

- Front: [http://localhost:3001](http://localhost:3001)
- API / Swagger: [http://localhost:3000/docs](http://localhost:3000/docs)

## Sistema web MVC (Entrega 1)

A interface web fica em `../frontend` (Next.js, a **View**) e consome esta API (**Controller + Model**). Tem login/cadastro, três perfis (ADMIN, EDITOR, USUARIO), o fluxo do aluno (questionário → resultado → trilhas) e um painel `/admin` com CRUD de **todas as tabelas**.
Todas as permissões são validadas por **middleware** (`src/middleware/`); o front só reflete o que a API autoriza.
Roteiro de apresentação: [docs/GUIA-APRESENTACAO.md](docs/GUIA-APRESENTACAO.md).

## API REST (Entrega 2)

- **Documentação completa:** [docs/API.md](docs/API.md) (rotas, parâmetros, corpos, autenticação e códigos de retorno).
- **Documentação interativa (Swagger UI):** `GET /docs` — especificação em `GET /openapi.json` (código em `src/docs/openapi.ts`).
- **Guia de arquitetura/apresentação:** [docs/GUIA-APRESENTACAO.md](docs/GUIA-APRESENTACAO.md).

### Autenticação e perfis

Token JWT no header `Authorization: Bearer <token>`, obtido em `POST /auth/login` ou `POST /auth/register`.
Três perfis: **ADMIN** (acesso total), **EDITOR** (gerencia o catálogo: áreas, trilhas, perguntas, alternativas e pesos) e **USUARIO** (responde ao questionário e vê o próprio resultado).
Toda rota exige token, exceto as públicas listadas em `src/middleware/regras-acesso.ts` (`/`, `/auth/register`, `/auth/login`, `/docs`, `/openapi.json`). A verificação é feita por middleware.

### Recursos (CRUD)

| Tabela | Rotas |
| --- | --- |
| `usuarios` | `/usuarios`, `/usuarios/:id` |
| `areas` | `/areas`, `/areas/:id` |
| `trilhas_conteudo` (1:N de área) | `/trilhas`, `/trilhas/:id`, `/areas/:id/trilhas` |
| `perguntas` | `/perguntas`, `/perguntas/:id` |
| `alternativas` (1:N de pergunta) | `/alternativas`, `/alternativas/:id`, `/perguntas/:id/alternativas` |
| `alternativa_peso` (**N:N** alternativa ↔ área) | `/alternativas/:id/pesos`, `/alternativas/:id/pesos/:areaId` |
| `avaliacoes` | `/avaliacoes`, `/avaliacoes/:id` |
| `respostas` | `/avaliacoes/:id/respostas`, `/respostas/:id` |
| `progresso_trilha` (**N:N** usuário ↔ etapa) | `/trilhas/:id/progresso` |
| `trilha_favorita` (**N:N** usuário ↔ área) | `/minhas-trilhas/:areaId/favorita` |
| `resultado_area` | `/avaliacoes/:id/resultados` (POST calcula, GET lê, PUT recalcula, DELETE apaga) |

### Testes

```bash
npm run test       # unitários (validação, paginação, ranking, regras de acesso)
npm run test:e2e   # fluxo completo da API (precisa de Postgres: npm run db:setup antes)
```
