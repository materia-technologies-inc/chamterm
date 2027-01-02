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

import type { CwIconButton, CwSecondaryTab, CwTabs } from '@materia-technologies-inc/chameleon-components-web';
import type { Mark } from './activity.ts';
import type { Group, Groups } from './groups.ts';
import { icon, iconButton } from './icons.ts';
import { paint } from './menu.ts';

type At = { x: number; y: number };

export type TabBarEvents = {
  select(terminal: number): void;
  close(terminal: number): void;
  open(): void;
  shellMenu(at: At): void;
  menu(terminal: number, at: At): void;
  selectGroup(group: Group): void;
  closeGroup(group: Group): void;
  groupMenu(group: Group, at: At): void;
};

const MARKS: Record<Mark, string> = { working: 'Working', blocked: 'Waiting for you', finished: 'Finished' };

type Tab = { element: CwSecondaryTab; number: HTMLElement; dot: HTMLElement; label: HTMLElement; close: CwIconButton };

/** The bar with a tab for each terminal of a tabbed group and one for each tiled group, and the color of each group in a line above its tabs. */
export class TabBar {
  private readonly tabs = document.createElement('cw-tabs') as CwTabs;
  private readonly byKey = new Map<string, Tab>();
  private active: CwSecondaryTab | undefined;

  constructor(bar: HTMLElement, private readonly events: TabBarEvents) {
    this.tabs.setAttribute('aria-label', 'Terminals');
    const add = iconButton('add', 'New terminal');
    add.classList.add('new-terminal');
    add.addEventListener('click', () => events.open());
    const choose = iconButton('choose', 'New terminal with another shell');
    choose.classList.add('choose-shell');
    choose.addEventListener('click', () => {
      const { left, bottom } = choose.getBoundingClientRect();
      events.shellMenu({ x: left, y: bottom });
    });
    bar.append(this.tabs, add, choose);
  }

  /** Makes the tabs those of `groups`. */
  show(groups: Groups, name: (terminal: number) => string, markOf: (group: Group, terminal: number) => Mark | null, numbers: boolean): void {
    const { tabs } = groups;
    const keys = tabs.map(({ group, terminal }) => group.tiles ? `group ${group.id}` : String(terminal));
    for (const [key, { element }] of this.byKey) {
      if (keys.includes(key)) continue;
      element.remove();
      this.byKey.delete(key);
    }
    for (const [at, { group, terminal }] of tabs.entries()) {
      const { element, number, dot, label, close } = this.tabOf(keys[at]!, group, terminal);
      paint(element, group.color);
      element.classList.toggle('first-of-group', tabs[at - 1]?.group !== group);
      const text = group.tiles ? group.name : name(terminal);
      if (label.textContent !== text) label.textContent = text;
      const shown = numbers ? String(groups.list.indexOf(group) + 1) : '';
      if (number.textContent !== shown) number.textContent = shown;
      const mark = markOf(group, terminal);
      dot.dataset.mark = mark ?? '';
      dot.ariaLabel = mark && MARKS[mark];
      // The label can be cut short, and what else belongs to the tab is nowhere else in the bar.
      element.title = [mark ? `${text}: ${MARKS[mark]}` : text, ...(group.tiles ? group.terminals.map(name) : [group.name])].join('\n');
      close.setAttribute('aria-label', `Close ${text}`);
      if (this.tabs.children[at] !== element) this.tabs.insertBefore(element, this.tabs.children[at] ?? null);
      if (terminal === groups.active) void this.select(element);
    }
  }

  /** The bar knows a new tab only once the tab has drawn itself, and until then selects another in its place. */
  private async select(tab: CwSecondaryTab): Promise<void> {
    this.active = tab;
    await tab.updateComplete;
    if (this.active !== tab || this.tabs.activeTab === tab) return;
    this.tabs.activeTab = tab;
  }

  /** The tab with a key, made on first use: of a group when it is tiled then, else of a terminal. */
  private tabOf(key: string, group: Group, terminal: number): Tab {
    const existing = this.byKey.get(key);
    if (existing) return existing;
    const { events } = this;
    const { select, close: end, menu } = group.tiles
      ? { select: () => events.selectGroup(group), close: () => events.closeGroup(group), menu: (at: At) => events.groupMenu(group, at) }
      : { select: () => events.select(terminal), close: () => events.close(terminal), menu: (at: At) => events.menu(terminal, at) };
    const element = document.createElement('cw-secondary-tab') as CwSecondaryTab;
    const content = document.createElement('span');
    content.className = 'tab';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.role = 'img';
    const label = document.createElement('span');
    label.className = 'label';
    const close = iconButton('close', 'Close');
    // The keyboard closes the selected terminal; the button is not a stop of its own inside a tab.
    close.buttonTabIndex = '-1';
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      end();
    });
    const number = document.createElement('span');
    number.className = 'number';
    content.append(number, dot, label, ...(group.tiles ? [icon('tiled')] : []), close);
    element.append(content);
    element.addEventListener('click', select);
    element.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      menu(event);
    });
    const tab = { element, number, dot, label, close };
    this.byKey.set(key, tab);
    return tab;
  }
}
