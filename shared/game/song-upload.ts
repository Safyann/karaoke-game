export function songUploadLimitLabel(bytes: number) {
  if (bytes % (1024 * 1024) === 0) {
    return `${bytes / (1024 * 1024)} МиБ`;
  }
  if (bytes % 1_000_000 === 0) {
    return `${bytes / 1_000_000} МБ`;
  }
  return `${bytes.toLocaleString('ru-RU')} байт`;
}

export async function encodeSongUpload(form: FormData, maxUpload: number) {
  const tooLarge = () =>
    new Error(
      `Уменьшите размер файлов. Лимит загрузки — ${songUploadLimitLabel(maxUpload)}.`,
    );
  let fileBytes = 0;
  for (const value of form.values()) {
    if (typeof value !== 'string') {
      fileBytes += value.size;
    }
  }
  if (fileBytes > maxUpload) {
    throw tooLarge();
  }

  const encoded = new Response(form);
  const body = await encoded.blob();
  if (body.size > maxUpload) {
    throw tooLarge();
  }
  // Blob lowercases its type. Keep the original multipart boundary.
  const contentType = encoded.headers.get('Content-Type');
  if (!contentType) {
    throw new Error('Не удалось подготовить загрузку песни.');
  }
  return { body, contentType };
}
