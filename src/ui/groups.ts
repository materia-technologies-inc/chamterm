/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-29  Mark Stega & Claude
 *              Created
 */

// The groups of an instance and the terminals in them (requirements 3.3): what the page shows, and nothing of the page.
import { GROUP_COLORS, type GroupColor } from './group-colors.ts';
import type { Layout } from './host.ts';
import { type Side, Tiles } from './tiles.ts';

export type Group = {
  readonly id: number;
  name: string;
  color: GroupColor;
  /** In the order of their tabs; never empty. */
  readonly terminals: number[];
  /** The one that was selected last, which is selected again with the group's one tab. */
  focused: number;
  /** How its terminals are arranged in tiled mode; null in tabbed mode. */
  tiles: Tiles | null;
};

/** A tab: one terminal of a tabbed group, or all of a tiled one, for which `terminal` is the one that it selects. */
export type Tab = { group: Group; terminal: number };

export class Groups {
  /** In their order, which gives them their numbers, 1 to n. */
  readonly list: Group[] = [];
  private palette = GROUP_COLORS;
  private lastId = 0;
  private selected: number | null = null;

  get colors(): readonly GroupColor[] {
    return this.palette;
  }

  /** Changes what each color is; a group keeps its place in the palette, and beyond its end its color. */
  set colors(colors: readonly GroupColor[]) {
    for (const group of this.list) group.color = colors[this.palette.indexOf(group.color)] ?? group.color;
    this.palette = colors;
  }

  /** The selected terminal; null once the last one has closed. */
  get active(): number | null {
    return this.selected;
  }

  /** Every terminal, in the order of the tabs. */
  get terminals(): number[] {
    return this.list.flatMap(({ terminals }) => terminals);
  }

  get tabs(): Tab[] {
    return this.list.flatMap((group) => (group.tiles ? [group.focused] : group.terminals).map((terminal) => ({ group, terminal })));
  }

  groupOf(terminal: number): Group | undefined {
    return this.list.find(({ terminals }) => terminals.includes(terminal));
  }

  /** Adds a group with one terminal, which is selected. `name` gets a number when another group has it. */
  create(terminal: number, name: string): Group {
    this.mustBeNew(terminal);
    const group = { id: ++this.lastId, name: this.unusedName(name), color: this.nextColor(), terminals: [terminal], focused: terminal, tiles: null };
    this.list.push(group);
    this.selected = terminal;
    return group;
  }

  /**
   * Adds a terminal at the end of a group, the selected one's unless another is given, and selects it. In a tiled group
   * it takes half the place of the one selected there, on the side given.
   */
  open(terminal: number, group = this.selected === null ? undefined : this.groupOf(this.selected), side: Side = 'right'): void {
    this.mustBeNew(terminal);
    if (!group) throw new Error('there is no group to open a terminal in');
    group.terminals.push(terminal);
    group.tiles?.split(group.focused, terminal, side);
    group.focused = terminal;
    this.selected = terminal;
  }

  /** The groups as they are, for the next instance here, with what `describe` says of each terminal. */
  layout<T>(describe: (terminal: number) => T): Layout<T> {
    return {
      selected: this.list.findIndex(({ terminals }) => terminals.includes(this.selected!)),
      groups: this.list.map(({ name, color, terminals, focused, tiles }) => ({
        name, color, focused: terminals.indexOf(focused), tiles: tiles?.saved(terminals) ?? null, terminals: terminals.map(describe),
      })),
    };
  }

  /** Makes the groups of a saved layout, where there are none yet. Gives each terminal a number, and returns what was saved of it. */
  restore<T>({ selected, groups }: Layout<T>, number: () => number): Map<number, T> {
    const saved = new Map<number, T>();
    for (const { name, color, terminals: described, focused, tiles } of groups) {
      const terminals = described.map((each) => {
        const terminal = number();
        saved.set(terminal, each);
        return terminal;
      });
      this.list.push({
        id: ++this.lastId, name, terminals, focused: terminals[focused]!, tiles: tiles === null ? null : Tiles.from(tiles, terminals),
        // The palette may have other shades for it by now.
        color: this.palette.find((each) => each.name === color.name) ?? color,
      });
    }
    this.select(this.list[selected]?.focused);
    return saved;
  }

  /** Does nothing for a terminal that is not there. */
  select(terminal: number | undefined): void {
    const group = terminal === undefined ? undefined : this.groupOf(terminal);
    if (!group) return;
    group.focused = terminal!;
    this.selected = terminal!;
  }

  /**
   * Takes a terminal out, and its group with it when it was the last one there. When it was selected, the next one of its
   * group is, else the one before it, else the nearest tab of another group.
   */
  close(terminal: number): void {
    const group = this.groupOf(terminal);
    if (!group) return;
    const at = group.terminals.indexOf(terminal);
    const all = this.terminals;
    const place = all.indexOf(terminal);
    if (this.selected === terminal) this.selected = group.terminals[at + 1] ?? group.terminals[at - 1] ?? all[place + 1] ?? all[place - 1] ?? null;
    this.takeOut(terminal, group);
    const now = this.selected === null ? undefined : this.groupOf(this.selected);
    // A tiled group comes back with the terminal that it had in focus.
    this.select(now !== group && now?.tiles ? now.focused : this.selected ?? undefined);
  }

  /** Takes a terminal from its group, which closes when it was the last one there. */
  private takeOut(terminal: number, group: Group): void {
    const at = group.terminals.indexOf(terminal);
    group.terminals.splice(at, 1);
    group.tiles?.close(terminal);
    if (group.focused === terminal) group.focused = group.terminals[at] ?? group.terminals[at - 1] ?? terminal;
    if (group.terminals.length === 0) this.list.splice(this.list.indexOf(group), 1);
  }

  /**
   * Moves a terminal to the end of another group, on a side of the one selected there when it is tiled. The group it
   * leaves closes when it was the last one there.
   */
  move(terminal: number, to: Group, side: Side = 'right'): void {
    const from = this.groupOf(terminal);
    if (!from || from === to || !this.list.includes(to)) return;
    this.takeOut(terminal, from);
    to.terminals.push(terminal);
    to.tiles?.split(to.focused, terminal, side);
    if (this.selected === terminal) to.focused = terminal;
  }

  /** Puts a group in tiled mode, in the default arrangement, or back in tabbed mode, which forgets it (Mark). */
  tile(group: Group, tiled: boolean): void {
    if (tiled !== Boolean(group.tiles)) group.tiles = tiled ? new Tiles(group.terminals) : null;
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
    return this.palette.reduce((best, color) => uses(color) < uses(best) ? color : best);
  }
}
