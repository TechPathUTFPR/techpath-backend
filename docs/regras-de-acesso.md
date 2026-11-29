# Regras de acesso aos dados (SCRUM-63)

O app **não acessa o banco diretamente**: tudo passa pela API NestJS, que aplica as regras abaixo.
(Não usamos Firebase, então não há "security rules" do Firestore; estas regras cumprem esse papel.)

## Autenticação

- `POST /users/register` e `POST /users/login` são as únicas rotas públicas de usuário. Devolvem um **JWT**
  assinado com `JWT_SECRET`, `role: "user"`, válido por `JWT_EXPIRES_IN` (padrão 7 dias).
- Todas as outras rotas do app usam o `UserJwtGuard`: exige `Authorization: Bearer <token>` válido **e**
  `role = "user"`. O token do administrador não serve nas rotas do app, e vice-versa.
- Senhas: mínimo de 8 caracteres, guardadas só como **hash bcrypt**. Nenhuma resposta devolve `senhaHash`.
- Trocar a senha (`PATCH /users/me`) exige a **senha atual** (`currentPassword`). Senha atual errada → 400
  (não 401, para o app não confundir com sessão expirada).

## Dono do dado

O id do usuário vem **sempre do token** (`sub`), nunca do corpo ou da URL.

| Recurso | Regra |
| --- | --- |
| `/users/me` | Só lê/edita/exclui a própria conta |
| `/avaliacoes/:id` (todas as rotas) | A avaliação precisa pertencer ao usuário do token. De outro usuário → **404** (não revela que existe) |
| `PUT /avaliacoes/:id/respostas` | Só em avaliação `EM_ANDAMENTO` (concluída → 409); só perguntas sorteadas para ela e opções existentes (400) |
| `POST /avaliacoes/:id/finalizar` | Só com 100% respondido (422 com a lista `faltam`) |
| `/avaliacoes/:id/trilha-ia` | Só para avaliação **concluída** do próprio usuário (em andamento → 409); no máximo 1 geração a cada 15 s por usuário (429) |
| Id malformado | 404 (ParseUUIDPipe) |

## O que o app nunca recebe

- **Área e peso das perguntas** (RN05): `GET /avaliacoes/:id` devolve só `id`, `ordem`, `enunciado` e a opção escolhida.
- **Valor numérico das opções**: `GET /questionario/opcoes` devolve só `id`, `rotulo` e `ordem`.
- **Chave do Gemini**: fica só na variável `GEMINI_API_KEY` do servidor. O app chama a nossa API, e a API chama o Gemini.

## Segredos e variáveis

| Variável | Onde | Versionada? |
| --- | --- | --- |
| `DATABASE_URL`, `JWT_SECRET`, `ADMIN_*`, `GEMINI_API_KEY` | `.env` do backend / variáveis do servidor | **Não** (`.env` no `.gitignore`; só `.env.example` com valores vazios ou de exemplo) |
| `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_URL` | `.env.local` do app | **Não**. São públicas por natureza (vão dentro do app), por isso nenhum segredo é colocado ali |

## No aparelho

- Token em **SecureStore** (Keychain/Keystore), não em AsyncStorage.
- Dados locais (cache, progresso, favoritos, foto) ficam em chaves **separadas por usuário**
  (`techpath.*:<id do usuário>`); ao sair da conta o app limpa a sessão e não mostra dados de outra pessoa.
- Qualquer resposta **401** em rota autenticada encerra a sessão e volta ao Login ("Sessão expirada").
