import type { ErrorRequestHandler, RequestHandler } from 'express';
import { json } from '../helpers/http.ts';

export const setResponseHeaders: RequestHandler = (
  _request,
  response,
  next,
) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  );
  next();
};

export const notFound: RequestHandler = (_request, response) => {
  return json(response, 404, { error: 'Страница не найдена.' });
};

export const handleError: ErrorRequestHandler = (
  error,
  _request,
  response,
  next,
) => {
  if (response.destroyed) {
    return;
  }
  if (response.headersSent) {
    return next(error);
  }
  if (error instanceof URIError) {
    return json(response, 400, { error: 'Некорректный адрес запроса.' });
  }
  console.error(error);
  return json(response, 500, { error: 'Ошибка сервера. Попробуй ещё раз.' });
};
