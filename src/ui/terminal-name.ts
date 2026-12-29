/**
 * What a terminal's tab says: the title its program set, as Claude Code does, else the name of its shell. A shell on
 * Windows starts with the path of its own file as its title, which names nothing.
 */
export function terminalName(title: string, shell: string): string {
  const name = title.trim();
  return name === '' || /^[^\s].*[\\/][^\\/]+\.exe$/i.test(name) ? shell : name;
}
