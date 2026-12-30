/**
 * The instance window's title: its directory, and the number of the selected group when it is not the first (Mark). One that
 * runs as administrator says so first, as the consoles of Windows do (Mark).
 */
export function windowTitle(directory: string, group: number, elevated: boolean): string {
  return `${elevated ? 'Administrator: ' : ''}ChamTerm - ${directory}${group > 1 ? ` (${group})` : ''}`;
}
