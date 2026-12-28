import { Router } from 'express';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const swaggerAssets = {
  '/api/docs/swagger-ui.css': require.resolve('swagger-ui-dist/swagger-ui.css'),
  '/api/docs/swagger-ui-bundle.js':
    require.resolve('swagger-ui-dist/swagger-ui-bundle.js'),
  '/api/docs/init.js': fileURLToPath(
    new URL('../docs/init.js', import.meta.url),
  ),
};

export function createDocsRoutes() {
  const routes = Router({ caseSensitive: true, strict: true });

  routes.get(['/api/docs', '/api/docs/'], (_request, response) => {
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'",
    );
    response.sendFile(
      fileURLToPath(new URL('../docs/index.html', import.meta.url)),
    );
  });
  routes.get('/openapi.yaml', (_request, response) => {
    response.type('application/yaml');
    response.sendFile(
      fileURLToPath(new URL('../../openapi.yaml', import.meta.url)),
    );
  });
  for (const [url, file] of Object.entries(swaggerAssets)) {
    routes.get(url, (_request, response) => response.sendFile(file));
  }
  return routes;
}
