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

import { draggable } from './drag.ts';
import type { Group, Groups } from './groups.ts';
import type { Place } from './host.ts';
import { icon, iconButton } from './icons.ts';
import { paint } from './menu.ts';

export type GroupControlEvents = {
  select(terminal: number): void;
  move(terminal: number, to: Group): void;
  openGroup(): void;
  groupMenu(group: Group, at: { x: number; y: number }): void;
  terminalMenu(terminal: number, at: { x: number; y: number }): void;
};

/** The side pane that lists every group and terminal (requirements 3.5). */
export class GroupControl {
  private readonly list = document.createElement('div');
  private readonly add = document.createElement('button');
  private dragging = false;
  /** What to show once a drag is over: a list built anew would take the dragged row away. */
  private waiting: (() => void) | null = null;
  /** Which groups and terminals the list has, in order. */
  private layout = '';

  constructor(private readonly events: GroupControlEvents) {
    this.list.className = 'groups';
    this.add.className = 'command';
    this.add.textContent = '+ New group';
    this.add.addEventListener('click', () => events.openGroup());
  }

  /** Puts the control in the side pane. */
  attach(pane: HTMLElement): void {
    if (this.list.parentElement !== pane) pane.replaceChildren(this.list, this.add);
  }

  show(groups: Groups, name: (terminal: number) => string, place: (terminal: number) => Place | undefined, numbers: boolean): void {
    const layout = JSON.stringify(groups.list.map(({ id, terminals }) => [id, terminals]));
    if (layout !== this.layout) {
      if (this.dragging) {
        this.waiting = () => this.show(groups, name, place, numbers);
        return;
      }
      this.layout = layout;
      this.build(groups);
    }
    // In place: a title can change many times a second, and a row built anew between press and release loses the click.
    for (const [i, group] of groups.list.entries()) {
      const section = this.list.children[i] as HTMLElement;
      section.ariaLabel = group.name;
      paint(section, group.color);
      const [heading, ...rows] = section.children;
      heading!.classList.toggle('tiled', group.tiles !== null);
      setText(heading!, '.number', numbers ? String(i + 1) : '');
      setText(heading!, '.label', group.name);
      setMenuName(heading!, group.name);
      for (const [n, terminal] of group.terminals.entries()) {
        const row = rows[n]!;
        const where = place(terminal);
        setText(row, '.label', name(terminal));
        setText(row, '.place', where ? describe(where) : '');
        setMenuName(row, name(terminal));
        row.classList.toggle('active', terminal === groups.active);
        row.querySelector('.choose')!.ariaCurrent = terminal === groups.active ? 'true' : null;
      }
    }
  }

  private build(groups: Groups): void {
    const focused = this.list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    this.list.replaceChildren(...groups.list.map((group) => {
      const section = document.createElement('section');
      section.dataset.group = String(group.id);
      section.append(this.groupRow(group), ...group.terminals.map((terminal) => this.terminalRow(terminal, groups)));
      return section;
    }));
    if (focused) this.list.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus();
  }

  private groupRow(group: Group): HTMLElement {
    const row = element('div', 'group-row');
    row.append(element('span', 'number'), element('span', 'dot'), element('span', 'label'), icon('tiled'), this.menuButton(`group-${group.id}`, (at) => this.events.groupMenu(group, at)));
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.events.groupMenu(group, event);
    });
    return row;
  }

  private terminalRow(terminal: number, groups: Groups): HTMLElement {
    const row = element('div', 'terminal-row');
    const choose = element('button', 'choose');
    choose.dataset.key = `terminal-${terminal}`;
    choose.append(element('span', 'label'), element('span', 'place'));
    choose.addEventListener('click', () => this.events.select(terminal));
    row.append(choose, this.menuButton(`menu-${terminal}`, (at) => this.events.terminalMenu(terminal, at)));
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.events.terminalMenu(terminal, event);
    });
    const target = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-group]') ?? null;
    const mark = (over: HTMLElement | null) => {
      for (const section of this.list.children) section.classList.toggle('drop', section === over && over !== row.parentElement);
    };
    draggable(row, {
      move: (x, y) => {
        this.dragging = true;
        row.classList.add('dragged');
        mark(target(x, y));
      },
      end: (at) => {
        this.dragging = false;
        row.classList.remove('dragged');
        mark(null);
        const over = at && target(at.x, at.y);
        const to = over && groups.list.find(({ id }) => String(id) === over.dataset.group);
        if (to) this.events.move(terminal, to);
        this.waiting?.();
        this.waiting = null;
      },
    });
    return row;
  }

  private menuButton(key: string, open: (at: { x: number; y: number }) => void): HTMLElement {
    const button = iconButton('more', 'Menu');
    button.dataset.key = key;
    button.addEventListener('click', () => {
      const { left, bottom } = button.getBoundingClientRect();
      open({ x: left, y: bottom });
    });
    return button;
  }
}

/** `api [fix-auth]` in a repository, else the name of the directory. */
export function describe({ directory, repository }: Place): string {
  if (!repository) return directory;
  return repository.branch ? `${repository.name} [${repository.branch}]` : repository.name;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), { className });
}

function setText(row: Element, part: string, text: string): void {
  const element = row.querySelector(part)!;
  if (element.textContent !== text) element.textContent = text;
}

function setMenuName(row: Element, name: string): void {
  const label = `Menu of ${name}`;
  const button = row.querySelector('cw-icon-button')!;
  if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
}
