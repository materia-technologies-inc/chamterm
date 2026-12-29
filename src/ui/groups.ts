// The groups of an instance and the terminals in them (requirements 3.3): what the page shows, and nothing of the page.
import { GROUP_COLORS, type GroupColor } from './group-colors.ts';

export type Group = {
  readonly id: number;
  name: string;
  color: GroupColor;
  /** In the order of their tabs; never empty. */
  readonly terminals: number[];
};

export class Groups {
  /** In their order, which gives them their numbers, 1 to n. */
  readonly list: Group[] = [];
  private lastId = 0;
  private selected: number | null = null;

  /** The selected terminal; null once the last one has closed. */
  get active(): number | null {
    return this.selected;
  }

  /** Every terminal, in the order of the tabs. */
  get terminals(): number[] {
    return this.list.flatMap(({ terminals }) => terminals);
  }

  groupOf(terminal: number): Group | undefined {
    return this.list.find(({ terminals }) => terminals.includes(terminal));
  }

  /** Adds a group with one terminal, which is selected. `name` gets a number when another group has it. */
  create(terminal: number, name: string): Group {
    this.mustBeNew(terminal);
    const group = { id: ++this.lastId, name: this.unusedName(name), color: this.nextColor(), terminals: [terminal] };
    this.list.push(group);
    this.selected = terminal;
    return group;
  }

  /** Adds a terminal at the end of a group, the selected one's unless another is given, and selects it. */
  open(terminal: number, group = this.selected === null ? undefined : this.groupOf(this.selected)): void {
    this.mustBeNew(terminal);
    if (!group) throw new Error('there is no group to open a terminal in');
    group.terminals.push(terminal);
    this.selected = terminal;
  }

  /** Does nothing for a terminal that is not there. */
  select(terminal: number | undefined): void {
    if (terminal !== undefined && this.groupOf(terminal)) this.selected = terminal;
  }

  /**
   * Takes a terminal out, and its group with it when it was the last one there. When it was selected, the next one of its
   * group is, else the one before it, else the nearest terminal of another group.
   */
  close(terminal: number): void {
    const group = this.groupOf(terminal);
    if (!group) return;
    const at = group.terminals.indexOf(terminal);
    const all = this.terminals;
    const place = all.indexOf(terminal);
    if (this.selected === terminal) this.selected = group.terminals[at + 1] ?? group.terminals[at - 1] ?? all[place + 1] ?? all[place - 1] ?? null;
    group.terminals.splice(at, 1);
    if (group.terminals.length === 0) this.list.splice(this.list.indexOf(group), 1);
  }

  /** Moves a terminal to the end of another group. The group it leaves closes when it was the last one there. */
  move(terminal: number, to: Group): void {
    const from = this.groupOf(terminal);
    if (!from || from === to || !this.list.includes(to)) return;
    from.terminals.splice(from.terminals.indexOf(terminal), 1);
    to.terminals.push(terminal);
    if (from.terminals.length === 0) this.list.splice(this.list.indexOf(from), 1);
  }

  /** Gives a group a name; one of nothing but spaces changes nothing. */
  rename(group: Group, name: string): void {
    group.name = name.trim() || group.name;
  }

  private mustBeNew(terminal: number): void {
    if (this.groupOf(terminal)) throw new Error(`terminal ${terminal} is in a group already`);
  }

  private unusedName(name: string): string {
    const used = new Set(this.list.map((group) => group.name));
    let unused = name;
    for (let i = 2; used.has(unused); i++) unused = `${name} (${i})`;
    return unused;
  }

  /** The first color of the palette that the fewest groups have. */
  private nextColor(): GroupColor {
    const uses = (color: GroupColor) => this.list.filter((group) => group.color === color).length;
    return GROUP_COLORS.reduce((best, color) => uses(color) < uses(best) ? color : best);
  }
}
