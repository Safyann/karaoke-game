import type { IncomingMessage, ServerResponse } from 'node:http';
export function json(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(data));
}
export async function readJson(
  request: IncomingMessage,
  maxBytes = 2048,
): Promise<Record<string, unknown>> {
  if (request.headers['content-type'] !== 'application/json') {
    throw new Error('Ожидается JSON.');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new Error('Слишком длинный запрос.');
    }
    chunks.push(chunk);
  }
  const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Проверь данные и попробуй снова.');
  }
  return data as Record<string, unknown>;
}
