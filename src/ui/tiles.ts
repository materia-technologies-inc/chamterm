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

// How a tiled group arranges its terminals (requirements 3.6): splits in splits, side by side or one below the other.

export type Side = 'right' | 'down';
export type Direction = 'left' | 'right' | 'up' | 'down';
/** A place in the view, in fractions of its width and height. */
export type Rect = { x: number; y: number; width: number; height: number };
/** Two or more parts side by side, or one below the other when `down`. Their shares add up to 1. */
export type Split = { readonly down: boolean; readonly parts: { node: Node; share: number }[] };
/** The line between a part and the next. `from` and `size` are the split's own, along the way the line moves. */
export type Divider = { split: Split; index: number; at: Rect; from: number; size: number };
type Node = number | Split;
/** The same for a saved layout: with the place of each terminal in its group for its number. */
export type SavedTiles = number | { down: boolean; parts: { node: SavedTiles; share: number }[] };

export class Tiles {
  private root: Node;

  /** The default arrangement: about as many columns as rows, the last columns with the most terminals. */
  constructor(terminals: readonly number[]) {
    const count = Math.ceil(Math.sqrt(terminals.length));
    const columns: Node[] = [];
    for (let at = 0, column = 0; column < count; column++) {
      const height = Math.floor((terminals.length + column) / count);
      columns.push(evenly(true, terminals.slice(at, at + height)));
      at += height;
    }
    this.root = evenly(false, columns);
  }

  /** The arrangement that `saved` gave, for the terminals of the group in their order. */
  static from(saved: SavedTiles, terminals: readonly number[]): Tiles {
    const tiles = new Tiles(terminals);
    tiles.root = mapped(saved, (at) => terminals[at]!);
    return tiles;
  }

  saved(terminals: readonly number[]): SavedTiles {
    return mapped(this.root, (terminal) => terminals.indexOf(terminal));
  }

  /** Puts a terminal beside or below another, which gives it half of its place. */
  split(terminal: number, added: number, side: Side): void {
    const down = side === 'down';
    const within = (node: Node): Node => {
      if (node === terminal) return evenly(down, [terminal, added]);
      if (typeof node === 'number') return node;
      const at = node.parts.findIndex((part) => part.node === terminal);
      if (at >= 0 && node.down === down) {
        const share = node.parts[at]!.share / 2;
        node.parts.splice(at, 1, { node: terminal, share }, { node: added, share });
      } else for (const part of node.parts) part.node = within(part.node);
      return node;
    };
    this.root = within(this.root);
  }

  /** Takes a terminal out. The one before it gets its place, or the one after it when it was the first. */
  close(terminal: number): void {
    const without = (node: Node): Node | null => {
      if (typeof node === 'number') return node === terminal ? null : node;
      for (const [i, part] of node.parts.entries()) {
        const left = without(part.node);
        if (left === part.node) continue;
        if (left === null) {
          node.parts.splice(i, 1);
          node.parts[Math.max(0, i - 1)]!.share += part.share;
        } else if (typeof left !== 'number' && left.down === node.down) {
          node.parts.splice(i, 1, ...left.parts.map((inner) => ({ node: inner.node, share: inner.share * part.share })));
        } else part.node = left;
        break;
      }
      return node.parts.length === 1 ? node.parts[0]!.node : node;
    };
    this.root = without(this.root) ?? this.root;
  }

  /** Moves the line after part `index` to `to`, a fraction of the split. Both parts beside it keep `least`. */
  resize(split: Split, index: number, to: number, least = 0): void {
    const [part, next] = [split.parts[index], split.parts[index + 1]];
    if (!part || !next) return;
    const before = split.parts.slice(0, index).reduce((sum, { share }) => sum + share, 0);
    const both = part.share + next.share;
    const kept = Math.min(least, both / 2);
    part.share = Math.min(Math.max(to - before, kept), both - kept);
    next.share = both - part.share;
  }

  layout(): { places: Map<number, Rect>; dividers: Divider[] } {
    const places = new Map<number, Rect>();
    const dividers: Divider[] = [];
    const place = (node: Node, at: Rect): void => {
      if (typeof node === 'number') {
        places.set(node, at);
        return;
      }
      const [from, size] = node.down ? [at.y, at.height] : [at.x, at.width];
      let start = from;
      for (const [index, part] of node.parts.entries()) {
        const length = part.share * size;
        if (index > 0) dividers.push({ split: node, index: index - 1, at: node.down ? { ...at, y: start, height: 0 } : { ...at, x: start, width: 0 }, from, size });
        place(part.node, node.down ? { ...at, y: start, height: length } : { ...at, x: start, width: length });
        start += length;
      }
    };
    place(this.root, { x: 0, y: 0, width: 1, height: 1 });
    return { places, dividers };
  }

  /** The terminal next to another in a direction, across from its middle; undefined at the edge. */
  neighbor(terminal: number, direction: Direction): number | undefined {
    const { places } = this.layout();
    const own = places.get(terminal);
    if (!own) return undefined;
    // Shares are fractions, whose sums are not exact.
    const near = 1e-6;
    const x = { left: own.x - near, right: own.x + own.width + near }[direction as 'left' | 'right'] ?? own.x + own.width / 2 + near;
    const y = { up: own.y - near, down: own.y + own.height + near }[direction as 'up' | 'down'] ?? own.y + own.height / 2 + near;
    return [...places].find(([, at]) => at.x <= x && x < at.x + at.width && at.y <= y && y < at.y + at.height)?.[0];
  }
}

const mapped = (node: SavedTiles, change: (terminal: number) => number): SavedTiles & Node =>
  typeof node === 'number' ? change(node) : { down: node.down, parts: node.parts.map((part) => ({ node: mapped(part.node, change), share: part.share })) };

function evenly(down: boolean, nodes: readonly Node[]): Node {
  return nodes.length === 1 ? nodes[0]! : { down, parts: nodes.map((node) => ({ node, share: 1 / nodes.length })) };
}
