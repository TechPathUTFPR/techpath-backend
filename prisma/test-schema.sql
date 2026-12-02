-- DDL equivalente ao prisma/schema.prisma, usado só para testes locais neste ambiente
-- (aqui o schema-engine do Prisma não pode ser baixado). No projeto real: `prisma db push`.
DROP SCHEMA public CASCADE; CREATE SCHEMA public;
CREATE TYPE "Perfil" AS ENUM ('ADMIN','EDITOR','USUARIO');
CREATE TABLE usuarios (id text PRIMARY KEY, nome text NOT NULL, email text NOT NULL UNIQUE, senha_hash text NOT NULL, data_nascimento timestamp(3), perfil "Perfil" NOT NULL DEFAULT 'USUARIO', criado_em timestamp(3) NOT NULL DEFAULT now());
CREATE TABLE areas (id text PRIMARY KEY, codigo text UNIQUE, nome text NOT NULL, descricao text, icone text, ativa boolean NOT NULL DEFAULT true, ordem int NOT NULL DEFAULT 0);
CREATE TABLE perguntas (id text PRIMARY KEY, codigo text UNIQUE, enunciado text NOT NULL, ordem int NOT NULL, ativa boolean NOT NULL DEFAULT true, area_id text REFERENCES areas(id) ON DELETE SET NULL ON UPDATE CASCADE, peso numeric(4,2) NOT NULL DEFAULT 1.00, criado_em timestamp(3) NOT NULL DEFAULT now(), atualizado_em timestamp(3) NOT NULL DEFAULT now());
CREATE INDEX ON perguntas(area_id);
CREATE TABLE alternativas (id text PRIMARY KEY, texto text NOT NULL, valor int, pergunta_id text NOT NULL REFERENCES perguntas(id) ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX ON alternativas(id, pergunta_id); CREATE INDEX ON alternativas(pergunta_id);
CREATE TABLE alternativa_peso (alternativa_id text NOT NULL REFERENCES alternativas(id) ON DELETE CASCADE, area_id text NOT NULL REFERENCES areas(id) ON DELETE CASCADE, peso int NOT NULL, PRIMARY KEY (alternativa_id, area_id));
CREATE INDEX ON alternativa_peso(area_id);
CREATE TABLE avaliacoes (id text PRIMARY KEY, usuario_id text NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, iniciada_em timestamp(3) NOT NULL DEFAULT now(), concluida_em timestamp(3), area_resultado_id text REFERENCES areas(id) ON DELETE SET NULL);
CREATE INDEX ON avaliacoes(usuario_id);
CREATE TABLE respostas (id text PRIMARY KEY, avaliacao_id text NOT NULL REFERENCES avaliacoes(id) ON DELETE CASCADE, pergunta_id text NOT NULL REFERENCES perguntas(id), alternativa_id text NOT NULL, FOREIGN KEY (alternativa_id, pergunta_id) REFERENCES alternativas(id, pergunta_id));
CREATE UNIQUE INDEX ON respostas(avaliacao_id, pergunta_id); CREATE INDEX ON respostas(pergunta_id); CREATE INDEX ON respostas(alternativa_id);
CREATE TABLE resultado_area (avaliacao_id text NOT NULL REFERENCES avaliacoes(id) ON DELETE CASCADE, area_id text NOT NULL REFERENCES areas(id) ON DELETE CASCADE, pontuacao int NOT NULL, percentual double precision NOT NULL, PRIMARY KEY (avaliacao_id, area_id));
CREATE TABLE trilhas_conteudo (id text PRIMARY KEY, area_id text NOT NULL REFERENCES areas(id) ON DELETE CASCADE, ordem int NOT NULL DEFAULT 0, titulo text NOT NULL, descricao text, motivo text, topicos text[] NOT NULL DEFAULT '{}', url text NOT NULL, tipo text NOT NULL, nivel text NOT NULL);
CREATE TABLE progresso_trilha (usuario_id text NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, trilha_id text NOT NULL REFERENCES trilhas_conteudo(id) ON DELETE CASCADE, concluida_em timestamp(3) NOT NULL DEFAULT now(), PRIMARY KEY (usuario_id, trilha_id));
CREATE INDEX ON progresso_trilha(trilha_id);
CREATE TABLE trilha_favorita (usuario_id text NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, area_id text NOT NULL REFERENCES areas(id) ON DELETE CASCADE, criado_em timestamp(3) NOT NULL DEFAULT now(), PRIMARY KEY (usuario_id, area_id));
CREATE INDEX ON trilha_favorita(area_id);
