# Guia para a apresentação — Entrega 2 (API REST)

> **Uma só aplicação para as duas disciplinas**: o `frontend/` (Next.js) é a *View* da Entrega 1 e o `backend/` (NestJS) é o *Controller + Model* e a API REST da Entrega 2. O front não decide permissões: tudo passa pelos mesmos **middlewares**.

## 0. Entrega 1 — MVC

| Camada | Onde |
| --- | --- |
| Model | `prisma/schema.prisma` + services (`src/*/*.service.ts`) |
| Controller | `src/*/*.controller.ts` (rotas) |
| View | `frontend/app/**` (páginas) e `frontend/components/**` |
| Segurança | `src/middleware/` — o front guarda o JWT em cookie httpOnly (`tp_token`) e o repassa como Bearer pelo proxy `/api/*` (BFF) |

Perfis: **ADMIN** (tudo), **EDITOR** (catálogo: áreas, trilhas, perguntas, alternativas, pesos) e **USUARIO** (questionário, resultado, trilhas). Relações: **N:N** `alternativa_peso`, `progresso_trilha`, `trilha_favorita`; **1:N** área→trilhas, área→perguntas, pergunta→alternativas, avaliação→respostas, avaliação→resultados. CRUD de todas as tabelas em `/admin`.

Resumo para explicar ao professor **como o código funciona e qual o fluxo de execução**.

## 1. Caminho de uma requisição

```
Cliente ──HTTP──▶ Express/Nest
                    │
        1. AutenticacaoMiddleware          → lê "Authorization: Bearer ...", valida assinatura e expiração
                    │                        rota pública (tabela de regras)? pula. Falhou → 401
        2. AutorizacaoMiddleware           → perfil x tabela de regras, dono do recurso, regras de campo. Falhou → 403/404
                    │
        3. ParseUUIDPipe                   → valida :id (UUID). Inválido → 400
                    │
        4. Controller                      → só recebe a requisição e chama o service (camada de rotas)
                    │
        5. Service                         → valida o corpo (Validador), aplica regras de negócio (avaliação
                    │                        concluída, alternativa pertence à pergunta...). NÃO decide permissões
        6. PrismaService ──▶ PostgreSQL    → consultas / transações
                    │
        7. PrismaExceptionFilter           → traduz erros do banco: P2002→409, P2003→409, P2025→404
                    ▼
                 Resposta JSON + código HTTP
```

## 2. Onde está cada requisito

| Requisito | Onde |
| --- | --- |
| Autenticação por token | `src/auth/auth.service.ts` (gera JWT) e `src/middleware/autenticacao.middleware.ts` (valida) |
| Controle de acesso por perfil | tabela `src/middleware/regras-acesso.ts` + `autorizacao.middleware.ts`; enum `Perfil` no `prisma/schema.prisma` |
| Rotas públicas | marcadas como `'publico'` na mesma tabela de regras |
| CRUD de todas as tabelas | um módulo por recurso: `usuarios/`, `areas/`, `trilhas/`, `perguntas/`, `alternativas/`, `avaliacoes/` (inclui respostas e resultados) |
| Relacionamento N:N | `alternativas.service.ts` → `definirPeso` / `removerPeso` (tabela `alternativa_peso`) |
| Relacionamentos 1:N | rotas aninhadas: `/areas/:id/trilhas`, `/perguntas/:id/alternativas`, `/avaliacoes/:id/respostas` |
| Documentação | `src/docs/openapi.ts` (Swagger em `/docs`) e `docs/API.md` |
| Princípios REST | substantivos no plural, verbos HTTP, status corretos, sub-recursos, stateless, paginação, erros padronizados |

## 3. Decisões que vale explicar

- **Middlewares globais ("secure by default")**: toda rota precisa de uma regra na tabela; sem regra, o acesso é negado (404). Esquecer de proteger uma rota nova não deixa buraco.
- **Perfil dentro do JWT**: o middleware decide o perfil sem consultar o banco (stateless). Contrapartida: mudar o perfil de alguém só vale quando o token expira (1 h).
- **Dono do recurso no middleware**: ele consulta o banco (`avaliacoes`/`respostas`) para saber *de quem é* o registro. Para outro usuário devolvemos **404** (não revela que existe). O service só aplica o *escopo* (`req.escopo`) calculado pelo middleware.
- **`PATCH` em vez de `PUT`** para atualização parcial; **`PUT`** só no peso N:N (`/alternativas/:id/pesos/:areaId`), porque ali é idempotente (cria ou substitui).
- **Alternativa é criada pela pergunta** (`POST /perguntas/:id/alternativas`): ela não existe sem a pergunta.
- **Resultado**: `POST /avaliacoes/:id/resultados` calcula o ranking de afinidade (`src/ranking/profile-ranking.ts`, questionário v1: 30 afirmações, escala 0–4), grava `resultado_area` e conclui a avaliação, tudo em transação. `PUT` recalcula; `DELETE` reabre a avaliação.
- **FK composta em `respostas`** (`alternativaId + perguntaId`): o banco impede escolher alternativa de outra pergunta; o service também valida e devolve 400 amigável.
- **Senhas**: `bcrypt` (hash + salt); o hash nunca sai na API (`USUARIO_PUBLICO`). No login, compara com um hash falso se o e-mail não existe, para não vazar por tempo de resposta.
- **Validação sem biblioteca externa**: `src/common/validation.ts` (`Validador`) acumula todos os erros e devolve um único 400.
- **Cadastro público nunca cria ADMIN/EDITOR**; só um ADMIN define perfis (evita escalonamento de privilégio).

## 4. Roteiro de demonstração (Swagger em `/docs`)

0. No front: cadastre um aluno, faça o questionário, veja o resultado e a trilha; entre como EDITOR e ADMIN e mostre `/admin`.
1. `POST /auth/login` com o ADMIN do `.env` → copiar `accessToken` → **Authorize**.
2. `GET /areas` com token (200) e **sem token** (401).
3. `POST /auth/register` (novo USUARIO) → tentar `POST /areas` (403).
4. Como ADMIN: criar área → criar trilha → `PUT /alternativas/:id/pesos/:areaId` (N:N).
5. Como USUARIO: `POST /avaliacoes` → `GET /perguntas?comAlternativas=true` → responder → `POST /avaliacoes/:id/resultados`.
6. Mostrar 409 (responder duas vezes) e 404 (avaliação de outro usuário).

## 5. Perguntas que o professor pode fazer

- *Diferença entre autenticação e autorização?* → Autenticação = quem é você (JWT válido, 401). Autorização = o que pode fazer (perfil/dono, 403/404).
- *Por que 401 e 403 são diferentes?* → 401 sem identidade válida; 403 identificado, mas sem permissão.
- *O que acontece se o token expirar?* → `verifyAsync` falha no `AutenticacaoMiddleware` → 401; cliente faz login de novo.
- *Onde fica o "middleware de autorização"?* → `src/middleware/autorizacao.middleware.ts`, registrado globalmente em `AppModule.configure()`. A tabela de permissões está em `src/middleware/regras-acesso.ts`.
- *Como funciona a relação N:N?* → Tabela associativa `alternativa_peso` com chave composta (`alternativaId`, `areaId`) e o atributo `peso`.
- *Por que `204` no DELETE?* → Sucesso sem corpo.
