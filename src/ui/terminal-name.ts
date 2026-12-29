/**
 * What a terminal's tab says: the name the user gave it, else the title its program set, as Claude Code does, else the
 * name of its shell. A shell on Windows starts with the path of its own file as its title, which names nothing.
 */
export function terminalName(given: string, title: string, shell: string): string {
  if (given.trim()) return given.trim();
  const name = title.trim();
  return name === '' || /^[^\s].*[\\/][^\\/]+\.exe$/i.test(name) ? shell : name;
}
