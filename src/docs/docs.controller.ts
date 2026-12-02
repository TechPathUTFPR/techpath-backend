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
      window.ui = SwaggerUIBundle({
        url: '/openapi.json',
        dom_id: '#swagger-ui',
        persistAuthorization: true,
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
