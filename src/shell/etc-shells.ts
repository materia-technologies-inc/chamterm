/** The shells that the text of /etc/shells lists, in its order, without comments and repeats (requirements 3.2). */
export function parseEtcShells(text: string): string[] {
  const paths = text.split('\n').map((line) => line.replace(/#.*/, '').trim());
  return [...new Set(paths.filter((path) => path.startsWith('/')))];
}
