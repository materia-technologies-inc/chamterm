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

import { draggable, keepsFocus } from './drag.ts';
import type { Group } from './groups.ts';
import { paint } from './menu.ts';
import type { Divider, Rect, Side } from './tiles.ts';

/** What a divider leaves of the terminals beside it, in pixels. */
const LEAST = 80;

export type TiledViewEvents = { /** A divider has moved. */ arranged(): void; select(terminal: number): void; menu(terminal: number, at: { x: number; y: number }): void; contextMenu(terminal: number, at: { x: number; y: number }): void };

/**
 * The client area: the selected terminal, or all those of its group when it is tiled. A terminal's element stays where
 * it is in the page and only gets another place on it, so that the terminal notices nothing but its size.
 */
export class TiledView {
  private readonly panes = new Map<number, { element: HTMLElement; title: HTMLElement }>();
  /** As many as the group in view needs, each with the divider that it now is. */
  private readonly dividers: { element: HTMLElement; divider: Divider }[] = [];
  private group: Group | undefined;

  constructor(private readonly view: HTMLElement, private readonly events: TiledViewEvents, private readonly mac: boolean) {}

  /** Makes room for a terminal, in the element that it returns. */
  add(terminal: number): HTMLElement {
    const { mac } = this;
    const element = document.createElement('div');
    element.className = 'pane';
    element.hidden = true;
    const title = document.createElement('div');
    title.className = 'tile-title';
    const screen = document.createElement('div');
    screen.className = 'screen';
    element.append(title, screen);
    element.addEventListener('focusin', () => this.events.select(terminal));
    keepsFocus(title);
    title.addEventListener('click', () => this.events.select(terminal));
    title.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.events.menu(terminal, event);
    });
    screen.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.events.contextMenu(terminal, event);
    }, { capture: true });
    // The right button is the menu's, and no report to a program that wants the mouse. On macOS, Ctrl makes it one.
    screen.addEventListener('mousedown', (event) => {
      if (event.button === 2 || (mac && event.button === 0 && event.ctrlKey)) event.stopPropagation();
    }, { capture: true });
    this.view.append(element);
    this.panes.set(terminal, { element, title });
    return screen;
  }

  remove(terminal: number): void {
    this.panes.get(terminal)?.element.remove();
    this.panes.delete(terminal);
  }

  /** Shows a group, or one terminal of it when it is tabbed. Returns the terminals that were not in view before. */
  show(group: Group, active: number): number[] {
    this.group = group;
    const inView = group.tiles ? group.terminals : [active];
    const appeared = inView.filter((terminal) => this.panes.get(terminal)?.element.hidden);
    for (const [terminal, { element }] of this.panes) {
      element.hidden = !inView.includes(terminal);
      element.classList.toggle('tiled', group.tiles !== null);
      element.classList.toggle('focused', terminal === active);
    }
    this.arrange();
    return appeared;
  }

  label(group: Group, name: (terminal: number) => string): void {
    paint(this.view, group.color);
    for (const terminal of group.terminals) {
      const title = this.panes.get(terminal)?.title;
      if (title && title.textContent !== name(terminal)) title.textContent = name(terminal);
    }
  }

  /** The side of a tiled group's selected terminal on which a new one has more room. A character is higher than wide. */
  roomierSide(group: Group | undefined): Side {
    const at = group?.tiles?.layout().places.get(group.focused);
    if (!at) return 'right';
    return at.width * this.view.clientWidth > 1.5 * at.height * this.view.clientHeight ? 'right' : 'down';
  }

  private arrange(): void {
    const layout = this.group?.tiles?.layout();
    for (const [terminal, { element }] of this.panes) {
      if (!element.hidden) put(element, layout?.places.get(terminal) ?? { x: 0, y: 0, width: 1, height: 1 });
    }
    const dividers = layout?.dividers ?? [];
    for (const { element } of this.dividers.splice(dividers.length)) element.remove();
    for (const [i, divider] of dividers.entries()) {
      const shown = this.dividers[i] ??= this.newDivider(divider);
      shown.divider = divider;
      const { element } = shown;
      element.classList.toggle('down', divider.split.down);
      element.classList.toggle('across', !divider.split.down);
      put(element, divider.at);
    }
  }

  private newDivider(first: Divider): { element: HTMLElement; divider: Divider } {
    const element = document.createElement('div');
    element.className = 'divider';
    element.role = 'separator';
    this.view.append(element);
    const shown = { element, divider: first };
    let dragged: { divider: Divider; from: number } | null = null;
    /** Moves the line to a place in the view, a fraction of it. */
    const moveTo = ({ split, index, from, size }: Divider, to: number) => {
      const all = split.down ? this.view.clientHeight : this.view.clientWidth;
      this.group?.tiles?.resize(split, index, (to - from) / size, LEAST / (size * all));
      this.arrange();
    };
    draggable(element, {
      move: (x, y) => {
        const { divider } = shown;
        const { down } = divider.split;
        dragged ??= { divider, from: down ? divider.at.y : divider.at.x };
        element.classList.add('dragged');
        const { left, top, width, height } = this.view.getBoundingClientRect();
        moveTo(dragged.divider, down ? (y - top) / height : (x - left) / width);
      },
      end: (at) => {
        element.classList.remove('dragged');
        // Given up with Escape, it goes back to where it was.
        if (!at && dragged) moveTo(dragged.divider, dragged.from);
        dragged = null;
        this.events.arranged();
      },
    });
    return shown;
  }
}

function put(element: HTMLElement, { x, y, width, height }: Rect): void {
  const [left, top] = [`${x * 100}%`, `${y * 100}%`];
  Object.assign(element.style, { left, top, width: width ? `${width * 100}%` : '', height: height ? `${height * 100}%` : '' });
}
