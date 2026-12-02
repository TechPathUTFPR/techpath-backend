/**
 * Trilhas de estudo por área (uma trilha = lista ordenada de etapas).
 * Conteúdo reaproveitado do catálogo de trilhas do app mobile.
 * Cada etapa vira uma linha em trilhas_conteudo.
 */
export interface EtapaSeed { ordem: number; titulo: string; descricao: string; motivo: string; topicos: string[]; url: string; tipo: string; nivel: string }
export const TRILHAS_V1_SEED: { area: string; etapas: EtapaSeed[] }[] = [
  {
    "area": "DEV",
    "etapas": [
      {
        "ordem": 1,
        "titulo": "Lógica de programação",
        "descricao": "A base para escrever qualquer programa.",
        "motivo": "Toda linguagem usa as mesmas ideias: variáveis, decisões e repetições. Dominar a lógica faz as próximas etapas ficarem muito mais fáceis.",
        "topicos": [
          "Variáveis e tipos de dados",
          "Condicionais (if/else)",
          "Laços de repetição",
          "Funções",
          "Resolver exercícios pequenos todos os dias"
        ],
        "url": "https://roadmap.sh/full-stack",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 2,
        "titulo": "Uma linguagem a fundo",
        "descricao": "Escolha JavaScript/TypeScript ou Python e vá além do básico.",
        "motivo": "Conhecer bem uma linguagem permite construir projetos completos e aprender outras com rapidez.",
        "topicos": [
          "Estruturas de dados (listas, objetos/dicionários)",
          "Tratamento de erros",
          "Módulos e pacotes",
          "Leitura de documentação"
        ],
        "url": "https://roadmap.sh/full-stack",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 3,
        "titulo": "Git e GitHub",
        "descricao": "Versionar código e colaborar com outras pessoas.",
        "motivo": "Todo time de software usa controle de versão. É também onde fica o seu portfólio.",
        "topicos": [
          "commit, branch e merge",
          "Pull requests e revisão de código",
          "Resolução de conflitos",
          "README bem escrito"
        ],
        "url": "https://roadmap.sh/full-stack",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 4,
        "titulo": "Web: front-end e back-end",
        "descricao": "Como sites e APIs funcionam por dentro.",
        "motivo": "A maioria das vagas de entrada envolve aplicações web e APIs HTTP.",
        "topicos": [
          "HTML, CSS e o DOM",
          "HTTP, rotas e JSON",
          "Uma API simples (Node/Express ou NestJS)",
          "Banco de dados relacional e SQL básico"
        ],
        "url": "https://roadmap.sh/full-stack",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 5,
        "titulo": "Projeto de portfólio",
        "descricao": "Um projeto completo para mostrar em entrevistas.",
        "motivo": "Projetos reais mostram o que você sabe fazer melhor do que qualquer certificado.",
        "topicos": [
          "Escopo pequeno e bem definido",
          "Testes automatizados básicos",
          "Deploy gratuito",
          "Apresentar o projeto em 2 minutos"
        ],
        "url": "https://roadmap.sh/full-stack",
        "tipo": "roteiro",
        "nivel": "avancado"
      }
    ]
  },
  {
    "area": "UX",
    "etapas": [
      {
        "ordem": 1,
        "titulo": "Fundamentos de UX",
        "descricao": "O que é experiência do usuário e por que ela importa.",
        "motivo": "UX é resolver o problema certo para as pessoas certas antes de desenhar telas.",
        "topicos": [
          "Usabilidade e as 10 heurísticas de Nielsen",
          "Design centrado no usuário",
          "Jornada do usuário",
          "Acessibilidade básica"
        ],
        "url": "https://roadmap.sh/ux-design",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 2,
        "titulo": "Pesquisa com usuários",
        "descricao": "Descobrir o que as pessoas precisam de verdade.",
        "motivo": "Decisões baseadas em pesquisa evitam construir algo que ninguém usa.",
        "topicos": [
          "Entrevistas",
          "Personas e mapas de empatia",
          "Questionários",
          "Síntese de descobertas"
        ],
        "url": "https://roadmap.sh/ux-design",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 3,
        "titulo": "Arquitetura de informação e wireframes",
        "descricao": "Organizar conteúdo e desenhar a estrutura das telas.",
        "motivo": "Uma boa estrutura deixa o produto fácil de navegar antes mesmo da parte visual.",
        "topicos": [
          "Card sorting",
          "Fluxos de navegação",
          "Wireframes de baixa fidelidade",
          "Hierarquia de conteúdo"
        ],
        "url": "https://roadmap.sh/ux-design",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 4,
        "titulo": "UI e Figma",
        "descricao": "Interface visual e protótipos navegáveis.",
        "motivo": "O Figma é a ferramenta padrão do mercado e o protótipo é como o time valida a ideia.",
        "topicos": [
          "Grid, espaçamento e tipografia",
          "Cores e contraste",
          "Componentes e auto layout",
          "Protótipo navegável"
        ],
        "url": "https://roadmap.sh/ux-design",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 5,
        "titulo": "Teste de usabilidade e portfólio",
        "descricao": "Validar com pessoas reais e contar a história do projeto.",
        "motivo": "Recrutadores querem ver o processo: problema, pesquisa, decisões e resultado.",
        "topicos": [
          "Roteiro de teste",
          "Métricas simples (sucesso, tempo, erros)",
          "Iteração",
          "Estudo de caso"
        ],
        "url": "https://roadmap.sh/ux-design",
        "tipo": "roteiro",
        "nivel": "avancado"
      }
    ]
  },
  {
    "area": "QA",
    "etapas": [
      {
        "ordem": 1,
        "titulo": "Fundamentos de teste de software",
        "descricao": "Por que testar e o que é qualidade.",
        "motivo": "Entender os princípios evita testar \"no escuro\" e ajuda a encontrar os defeitos que importam.",
        "topicos": [
          "Erro, defeito e falha",
          "Níveis de teste (unidade, integração, sistema)",
          "Tipos de teste (funcional, não funcional)",
          "Os 7 princípios do teste"
        ],
        "url": "https://roadmap.sh/qa",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 2,
        "titulo": "Casos de teste e técnicas",
        "descricao": "Planejar testes que cobrem o que é importante.",
        "motivo": "Técnicas como partição e valor-limite encontram muitos defeitos com poucos testes.",
        "topicos": [
          "Partição de equivalência",
          "Análise de valor-limite",
          "Tabela de decisão",
          "Escrita de casos e relatórios de bug"
        ],
        "url": "https://roadmap.sh/qa",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 3,
        "titulo": "Testes de API",
        "descricao": "Testar o back-end sem depender da tela.",
        "motivo": "Grande parte das regras de negócio está nas APIs; testá-las é rápido e confiável.",
        "topicos": [
          "HTTP, status e JSON",
          "Postman ou Insomnia",
          "Asserções e coleções",
          "Testes de erro (400, 401, 404)"
        ],
        "url": "https://roadmap.sh/qa",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 4,
        "titulo": "Automação de testes",
        "descricao": "Deixar o computador repetir os testes por você.",
        "motivo": "Testes automatizados rodam a cada mudança e evitam que bugs antigos voltem.",
        "topicos": [
          "Testes unitários (Jest/Vitest)",
          "Testes de interface (Playwright ou Cypress)",
          "Page Objects",
          "Boas práticas de dados de teste"
        ],
        "url": "https://roadmap.sh/qa",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 5,
        "titulo": "Qualidade contínua",
        "descricao": "Testes no dia a dia do time.",
        "motivo": "QA moderno participa desde o refinamento até o deploy, não só no fim.",
        "topicos": [
          "Testes no pipeline de CI",
          "BDD e critérios de aceite",
          "Testes exploratórios",
          "Métricas de qualidade"
        ],
        "url": "https://roadmap.sh/qa",
        "tipo": "roteiro",
        "nivel": "avancado"
      }
    ]
  },
  {
    "area": "DSO",
    "etapas": [
      {
        "ordem": 1,
        "titulo": "Linux e terminal",
        "descricao": "O ambiente onde a maioria dos servidores roda.",
        "motivo": "Quase toda infraestrutura usa Linux; o terminal é a ferramenta principal da área.",
        "topicos": [
          "Navegação e arquivos",
          "Permissões e usuários",
          "Processos e serviços",
          "Scripts em Bash"
        ],
        "url": "https://roadmap.sh/devops",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 2,
        "titulo": "Redes e nuvem",
        "descricao": "Como as aplicações se comunicam e onde ficam hospedadas.",
        "motivo": "Sem entender redes e nuvem não dá para publicar nem proteger um sistema.",
        "topicos": [
          "IP, DNS, portas e HTTP/HTTPS",
          "Modelos de nuvem (IaaS, PaaS, SaaS)",
          "Máquinas virtuais",
          "Custos e regiões"
        ],
        "url": "https://roadmap.sh/devops",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 3,
        "titulo": "Containers com Docker",
        "descricao": "Empacotar aplicações para rodarem igual em qualquer lugar.",
        "motivo": "Containers são o padrão para desenvolver e publicar sistemas hoje.",
        "topicos": [
          "Imagens e containers",
          "Dockerfile",
          "Volumes e redes",
          "Docker Compose"
        ],
        "url": "https://roadmap.sh/devops",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 4,
        "titulo": "CI/CD e automação",
        "descricao": "O caminho automático do código até a produção.",
        "motivo": "Automatizar build, testes e deploy reduz erros e acelera entregas.",
        "topicos": [
          "Pipelines no GitHub Actions",
          "Build e testes automáticos",
          "Deploy automatizado",
          "Infraestrutura como código (noções de Terraform)"
        ],
        "url": "https://roadmap.sh/devops",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 5,
        "titulo": "Segurança e observabilidade",
        "descricao": "Proteger e monitorar o sistema em produção.",
        "motivo": "O \"Sec\" de DevSecOps: segurança precisa estar em todas as etapas, e problemas precisam ser vistos rápido.",
        "topicos": [
          "OWASP Top 10",
          "Gestão de segredos (nunca no repositório)",
          "Logs, métricas e alertas",
          "Backups e recuperação"
        ],
        "url": "https://roadmap.sh/devops",
        "tipo": "roteiro",
        "nivel": "avancado"
      }
    ]
  },
  {
    "area": "DAD",
    "etapas": [
      {
        "ordem": 1,
        "titulo": "Planilhas e estatística básica",
        "descricao": "Organizar dados e tirar as primeiras conclusões.",
        "motivo": "Planilhas ainda são a ferramenta de dados mais usada nas empresas.",
        "topicos": [
          "Fórmulas e tabelas dinâmicas",
          "Média, mediana e desvio padrão",
          "Limpeza de dados",
          "Gráficos adequados"
        ],
        "url": "https://roadmap.sh/data-analyst",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 2,
        "titulo": "SQL",
        "descricao": "Consultar bancos de dados diretamente.",
        "motivo": "Quase toda vaga de dados pede SQL: é como você acessa os dados da empresa.",
        "topicos": [
          "SELECT, WHERE e ORDER BY",
          "JOIN entre tabelas",
          "GROUP BY e agregações",
          "Subconsultas"
        ],
        "url": "https://roadmap.sh/data-analyst",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 3,
        "titulo": "Python para dados",
        "descricao": "Automatizar análises com código.",
        "motivo": "Python com pandas resolve em minutos o que levaria horas em planilhas.",
        "topicos": [
          "pandas: leitura e filtros",
          "Agrupamentos e junções",
          "Tratamento de valores ausentes",
          "Notebooks"
        ],
        "url": "https://roadmap.sh/data-analyst",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 4,
        "titulo": "Visualização e storytelling",
        "descricao": "Transformar números em decisões.",
        "motivo": "Uma análise só gera valor quando alguém entende e age a partir dela.",
        "topicos": [
          "Escolha do gráfico certo",
          "Dashboards (Power BI ou Looker Studio)",
          "Narrativa com dados",
          "Erros comuns em gráficos"
        ],
        "url": "https://roadmap.sh/data-analyst",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 5,
        "titulo": "Introdução a IA e aprendizado de máquina",
        "descricao": "O próximo passo depois da análise.",
        "motivo": "Modelos preditivos e IA generativa estão cada vez mais presentes no trabalho com dados.",
        "topicos": [
          "Regressão e classificação",
          "Treino e teste",
          "Métricas de avaliação",
          "Ética e vieses"
        ],
        "url": "https://roadmap.sh/data-analyst",
        "tipo": "roteiro",
        "nivel": "avancado"
      }
    ]
  },
  {
    "area": "PRD",
    "etapas": [
      {
        "ordem": 1,
        "titulo": "O papel de produto",
        "descricao": "O que faz quem gerencia um produto digital.",
        "motivo": "Produto decide o que construir e por quê — entender o papel ajuda a escolher onde atuar.",
        "topicos": [
          "Product Manager x Product Owner",
          "Ciclo de vida do produto",
          "Visão e estratégia",
          "Métricas de sucesso"
        ],
        "url": "https://roadmap.sh/product-manager",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 2,
        "titulo": "Descoberta de produto",
        "descricao": "Encontrar o problema certo antes da solução.",
        "motivo": "A maioria das funcionalidades não é usada; descoberta reduz esse desperdício.",
        "topicos": [
          "Entrevistas com clientes",
          "Hipóteses e experimentos",
          "Proposta de valor",
          "MVP"
        ],
        "url": "https://roadmap.sh/product-manager",
        "tipo": "roteiro",
        "nivel": "basico"
      },
      {
        "ordem": 3,
        "titulo": "Ágil e Scrum na prática",
        "descricao": "Trabalhar em ciclos curtos com o time.",
        "motivo": "É o modo de trabalho da maioria dos times de software.",
        "topicos": [
          "Scrum: papéis, eventos e artefatos",
          "Kanban",
          "Histórias de usuário e critérios de aceite",
          "Refinamento do backlog"
        ],
        "url": "https://roadmap.sh/product-manager",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 4,
        "titulo": "Priorização e roadmap",
        "descricao": "Dizer \"não\" com critério.",
        "motivo": "Os recursos são limitados; priorizar bem é o que mais gera resultado.",
        "topicos": [
          "RICE e MoSCoW",
          "Roadmap baseado em resultados",
          "Comunicação com stakeholders",
          "Trade-offs técnicos"
        ],
        "url": "https://roadmap.sh/product-manager",
        "tipo": "roteiro",
        "nivel": "intermediario"
      },
      {
        "ordem": 5,
        "titulo": "Métricas e dados de produto",
        "descricao": "Saber se o produto está funcionando.",
        "motivo": "Sem métricas, decisões de produto viram opinião.",
        "topicos": [
          "Funil e métricas AARRR",
          "Retenção e engajamento",
          "Testes A/B",
          "Noções de SQL para PMs"
        ],
        "url": "https://roadmap.sh/product-manager",
        "tipo": "roteiro",
        "nivel": "avancado"
      }
    ]
  }
];
