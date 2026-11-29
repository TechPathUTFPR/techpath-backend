# Modelagem do banco de dados (SCRUM-63)

Banco: **PostgreSQL**, acessado pelo **Prisma 7** (`prisma/schema.prisma`). As tabelas são criadas com
`npx prisma db push` e os dados fixos (6 áreas, 5 opções e 30 perguntas do questionário v1) são
inseridos pela própria API ao iniciar (`QuestionnaireSeedService`, idempotente).

## Diagrama ER

```mermaid
erDiagram
  usuarios ||--o{ avaliacoes : "faz"
  areas ||--o{ perguntas : "classifica"
  avaliacoes ||--o{ avaliacao_perguntas : "sorteia (ordem)"
  perguntas ||--o{ avaliacao_perguntas : ""
  avaliacoes ||--o{ respostas : "recebe"
  perguntas ||--o{ respostas : ""
  opcoes_resposta ||--o{ respostas : ""
  areas ||--o{ respostas : "cópia da área"
  avaliacoes ||--o{ resultado_area : "gera"
  areas ||--o{ resultado_area : ""
  areas |o--o{ avaliacoes : "área principal"
  avaliacoes ||--o| trilhas_ia : "trilha da IA"
  areas ||--o{ trilhas_conteudo : ""

  usuarios {
    uuid id PK
    text nome
    text email UK
    text senha_hash
    timestamp criado_em
    timestamp atualizado_em
  }
  areas {
    int id PK
    text codigo UK "DEV, UX, QA, DSO, DAD, PRD"
    text nome
    text descricao
    int ordem
    bool ativa
  }
  perguntas {
    int id PK
    text codigo UK "DEV-01..."
    text enunciado
    int area_id FK
    decimal peso "4,2"
    bool ativa
  }
  opcoes_resposta {
    int id PK
    text rotulo "Nunca ... Sempre é verdade"
    int valor "0 a 4"
    int ordem UK
  }
  avaliacoes {
    uuid id PK
    uuid usuario_id FK
    enum status "EM_ANDAMENTO | CONCLUIDA"
    timestamp iniciada_em
    timestamp concluida_em
    int area_principal_id FK
    bool perfil_hibrido
  }
  avaliacao_perguntas {
    uuid avaliacao_id PK
    int pergunta_id PK
    int ordem "único por avaliação"
  }
  respostas {
    uuid id PK
    uuid avaliacao_id FK
    int pergunta_id FK
    int opcao_id FK
    int valor "cópia"
    decimal peso "cópia"
    int area_id "cópia"
  }
  resultado_area {
    uuid avaliacao_id PK
    int area_id PK
    decimal pontos
    decimal pontos_max
    decimal percentual
    int qtd_sempre
    int posicao
    bool principal
  }
  trilhas_ia {
    uuid avaliacao_id PK
    json conteudo
    text modelo
    timestamp gerada_em
  }
  trilhas_conteudo {
    uuid id PK
    int area_id FK
    text titulo
    text url
    text tipo
    text nivel
  }
```

## Decisões importantes

| Decisão | Por quê |
| --- | --- |
| `avaliacao_perguntas` guarda a **ordem sorteada** de cada avaliação | A ordem é sorteada uma vez (RN13) e precisa ser a mesma ao retomar em outro aparelho (RN07) |
| `respostas` copia `valor`, `peso` e `area_id` no momento da resposta | Se o peso/área de uma pergunta mudar depois, os resultados antigos não mudam (histórico confiável) |
| `respostas` tem `UNIQUE (avaliacao_id, pergunta_id)` | Responder de novo **atualiza** (upsert), nunca duplica (RN06) |
| Índice único parcial `avaliacoes_uma_em_andamento ON avaliacoes(usuario_id) WHERE status = 'EM_ANDAMENTO'` | No máximo **uma** avaliação em andamento por usuário, mesmo com dois toques/aparelhos ao mesmo tempo. Criado pela API ao iniciar (o Prisma não descreve índice parcial) |
| `resultado_area` guarda o ranking calculado | O cálculo roda **uma vez**, no backend (RN10); histórico e resultado só leem |
| `ON DELETE CASCADE` de `usuarios` → `avaliacoes` → respostas/resultado/trilha | Excluir conta ou avaliação (CRUD do app) não deixa dados órfãos (LGPD) |
| `trilhas_ia.conteudo` é `JSON` já **validado** | A resposta do Gemini é conferida (`parseTrilhaIa`) antes de gravar; uma trilha por avaliação, regenerar substitui |
| Perguntas nunca são apagadas, só `ativa = false` | Avaliações antigas continuam apontando para elas |

## Onde cada dado mora

| Dado | Servidor (PostgreSQL) | Aparelho (AsyncStorage / SecureStore) |
| --- | --- | --- |
| Conta, senha (hash bcrypt) | ✔ | — |
| Token JWT | — | SecureStore (`techpath.accessToken`) |
| Avaliações, respostas, resultados | ✔ (fonte da verdade) | cópia em cache para abrir offline |
| Trilha gerada pela IA | ✔ `trilhas_ia` | cópia para abrir offline |
| Progresso das etapas, favoritos, foto de perfil | — | ✔ por usuário |
