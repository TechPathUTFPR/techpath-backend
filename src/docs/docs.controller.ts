import { Controller, Get, Header } from '@nestjs/common';
import { openApiSpec } from './openapi.js';

const PAGINA_SWAGGER = `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>TechPath API - Documentação</title>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      const base = window.location.pathname.replace(/\\/docs\\/?$/, '');
      fetch(base + '/openapi.json')
        .then((resposta) => {
          if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
          return resposta.json();
        })
        .then((spec) => {
          spec.servers = [{ url: base || '/', description: 'Servidor atual' }];
          window.ui = SwaggerUIBundle({
            spec,
            dom_id: '#swagger-ui',
            persistAuthorization: true,
          });
        })
        .catch((erro) => {
          document.getElementById('swagger-ui').textContent =
            'Não foi possível carregar a especificação OpenAPI (' + erro.message + ').';
        });
    </script>
  </body>
</html>`;

/** Documentação interativa (Swagger UI) e especificação OpenAPI em JSON. */
@Controller()
export class DocsController {
  @Get('openapi.json')
  especificacao() {
    return openApiSpec;
  }
  @Get('docs')
  @Header('Content-Type', 'text/html; charset=utf-8')
  pagina() {
    return PAGINA_SWAGGER;
  }
}
