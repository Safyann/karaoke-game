import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { json, readJson } from '../helpers/http.ts';

const cookieName = '__Host-karaoke-host';
const cookieOptions = {
  path: '/',
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
} as const;
const sessionLifetime = 12 * 60 * 60 * 1000;
const attemptWindow = 60 * 1000;
const maxFailedAttempts = 10;

export interface PublicHost {
  origin: string;
  password: string;
}

export function readPublicHost({
  KARAOKE_PUBLIC_ORIGIN: origin,
  KARAOKE_HOST_PASSWORD: password,
}: NodeJS.ProcessEnv): PublicHost | undefined {
  if (origin === undefined && password === undefined) {
    return;
  }
  const url = URL.parse(origin ?? '');
  if (
    !url ||
    (origin !== url.origin && origin !== url.origin + '/') ||
    url.protocol !== 'https:'
  ) {
    throw new Error(
      'В KARAOKE_PUBLIC_ORIGIN укажите публичный HTTPS-адрес без пути.',
    );
  }
  if (!password || password.length < 16 || password.length > 128) {
    throw new Error(
      'В KARAOKE_HOST_PASSWORD укажите пароль длиной от 16 до 128 символов.',
    );
  }
  return { origin: url.origin, password };
}

function passwordDigest(password: string) {
  return createHash('sha256').update(password).digest();
}

function sessionId(request: Request) {
  return request.headers.cookie?.match(
    /(?:^|;\s*)__Host-karaoke-host=([a-f0-9]{64})(?=;|$)/,
  )?.[1];
}

export function createHostAccess(publicHost?: PublicHost) {
  const sessions = new Map<string, number>();
  const expectedPassword = publicHost && passwordDigest(publicHost.password);
  const failures = new Map<string, { count: number; resetAt: number }>();

  function isHost(request: Request) {
    if (publicHost) {
      const id = sessionId(request);
      return id !== undefined && (sessions.get(id) ?? 0) > Date.now();
    }
    return (
      request.socket.remoteAddress === '127.0.0.1' &&
      /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(request.headers.host ?? '')
    );
  }

  function canManage(request: Request) {
    return (
      isHost(request) &&
      (!publicHost ||
        request.method === 'GET' ||
        request.method === 'HEAD' ||
        request.headers.origin === publicHost.origin)
    );
  }

  function requireHost(error: string, status = 403): RequestHandler {
    return (request, response, next) => {
      if (canManage(request)) {
        return next();
      }
      return json(response, status, {
        error: publicHost && status === 403 ? 'Войдите как ведущий.' : error,
      });
    };
  }

  const login: RequestHandler = async (request, response) => {
    if (!expectedPassword || request.headers.origin !== publicHost?.origin) {
      return json(response, 403, {
        error: 'Откройте страницу входа ведущего.',
      });
    }

    let data;
    try {
      data = await readJson(request);
    } catch {
      return json(response, 400, { error: 'Не удалось прочитать пароль.' });
    }

    const now = Date.now();
    for (const [ip, { resetAt }] of failures) {
      if (now >= resetAt) {
        failures.delete(ip);
      }
    }
    const ip = request.ip ?? '';
    const attempts = failures.get(ip) ?? {
      count: 0,
      resetAt: now + attemptWindow,
    };
    if (attempts.count >= maxFailedAttempts) {
      response.setHeader(
        'Retry-After',
        Math.ceil((attempts.resetAt - now) / 1000),
      );
      return json(response, 429, {
        error: 'Слишком много попыток. Попробуйте через минуту.',
      });
    }
    if (
      typeof data.password !== 'string' ||
      !timingSafeEqual(passwordDigest(data.password), expectedPassword)
    ) {
      attempts.count++;
      failures.set(ip, attempts);
      return json(response, 401, { error: 'Неверный пароль ведущего.' });
    }

    failures.delete(ip);
    for (const [id, expiresAt] of sessions) {
      if (expiresAt <= now) {
        sessions.delete(id);
      }
    }
    const previousId = sessionId(request);
    if (previousId) {
      sessions.delete(previousId);
    }
    const id = randomBytes(32).toString('hex');
    sessions.set(id, now + sessionLifetime);
    response.cookie(cookieName, id, {
      ...cookieOptions,
      maxAge: sessionLifetime,
    });
    return json(response, 200, { ok: true });
  };

  const logout: RequestHandler = (request, response) => {
    if (!publicHost || request.headers.origin !== publicHost.origin) {
      return json(response, 403, { error: 'Откройте экран ведущего.' });
    }
    const id = sessionId(request);
    if (id) {
      sessions.delete(id);
    }
    response.clearCookie(cookieName, cookieOptions);
    return response.redirect(303, '/');
  };

  return { isHost, canManage, requireHost, login, logout };
}

export type HostAccess = ReturnType<typeof createHostAccess>;
