/** Whether a link may leave for the browser: http and https only, so that a program's output cannot start another app. */
export function mayOpen(url: string): boolean {
  if (/[\s\p{Cc}]/u.test(url) || !URL.canParse(url)) return false;
  const { protocol, hostname } = new URL(url);
  return (protocol === 'http:' || protocol === 'https:') && hostname !== '';
}
