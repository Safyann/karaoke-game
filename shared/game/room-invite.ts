export function roomInviteUrl(origin: string, code: string) {
  const url = new URL('/join', origin);
  url.searchParams.set('room', code);
  return url.href;
}
