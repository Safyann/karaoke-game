interface RequestOptions {
  body?: object;
  contentType?: string;
  method?: 'POST' | 'PUT';
  playerId?: string;
  signal?: AbortSignal;
}

export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function request<T>(
  path: string,
  { body, contentType, method, playerId, signal }: RequestOptions = {},
) {
  const headers = new Headers();
  if (playerId) {
    headers.set('X-Player-Id', playerId);
  }
  const isRaw = body instanceof FormData || body instanceof Blob;
  if (contentType) {
    headers.set('Content-Type', contentType);
  } else if (body && !isRaw) {
    headers.set('Content-Type', 'application/json');
  }
  let response: Response;
  try {
    response = await fetch(path, {
      method: method ?? (body ? 'POST' : 'GET'),
      body: isRaw ? body : body && JSON.stringify(body),
      headers,
      signal,
    });
  } catch {
    throw new Error('Нет связи с сервером. Проверьте подключение к сети.');
  }
  if (!response.ok) {
    const data: { error?: string } = await response.json().catch(() => ({}));
    throw new RequestError(
      data.error ?? 'Сервер не смог обработать запрос.',
      response.status,
    );
  }
  return (await response.json()) as T;
}
