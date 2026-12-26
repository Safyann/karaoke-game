import type { IncomingMessage } from 'node:http';
import type { RequestHandler } from 'express';
import { json } from '../helpers/http.ts';

export function isHost(request: IncomingMessage) {
  return (
    request.socket.remoteAddress === '127.0.0.1' &&
    /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(request.headers.host ?? '')
  );
}

export function requireHost(error: string, status = 403): RequestHandler {
  return (request, response, next) => {
    if (isHost(request)) return next();
    return json(response, status, { error });
  };
}
