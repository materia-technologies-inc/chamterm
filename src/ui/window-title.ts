/** The instance window's title: its directory, and the number of the selected group when it is not the first (Mark). */
export function windowTitle(directory: string, group: number): string {
  return `ChamTerm - ${directory}${group > 1 ? ` (${group})` : ''}`;
}
