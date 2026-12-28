interface RequestOptions {
  body?: object;
  method?: 'POST' | 'PUT';
  playerId?: string;
  signal?: AbortSignal;
}

export async function request<T>(
  path: string,
  { body, method, playerId, signal }: RequestOptions = {},
) {
  const headers = new Headers();
  if (playerId) {
    headers.set('X-Player-Id', playerId);
  }
  const isRaw = body instanceof FormData || body instanceof Blob;
  if (body && !isRaw) {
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
    throw new Error(data.error ?? 'Сервер не смог обработать запрос.');
  }
  return (await response.json()) as T;
}
