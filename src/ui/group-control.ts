import { draggable } from './drag.ts';
import type { Group, Groups } from './groups.ts';
import type { Place } from './host.ts';
import { iconButton } from './icons.ts';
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
  private last = '';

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

  show(groups: Groups, name: (terminal: number) => string, place: (terminal: number) => Place | undefined): void {
    if (this.dragging) {
      this.waiting = () => this.show(groups, name, place);
      return;
    }
    // Titles change often, as an agent's does while it works; what looks the same is left alone.
    const now = JSON.stringify([groups.active, groups.list.map(({ id, name: group, color, terminals }) => [id, group, color.name, terminals.map((terminal) => [terminal, name(terminal), place(terminal)])])]);
    if (now === this.last) return;
    this.last = now;
    const focused = this.list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    this.list.replaceChildren(...groups.list.map((group) => {
      const section = document.createElement('section');
      section.ariaLabel = group.name;
      section.dataset.group = String(group.id);
      paint(section, group.color);
      section.append(
        this.groupRow(group),
        ...group.terminals.map((terminal) => this.terminalRow(terminal, name(terminal), place(terminal), terminal === groups.active, groups)),
      );
      return section;
    }));
    if (focused) this.list.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus();
  }

  private groupRow(group: Group): HTMLElement {
    const row = element('div', 'group-row');
    row.append(element('span', 'dot'), element('span', 'label', group.name), this.menuButton(group.name, `group-${group.id}`, (at) => this.events.groupMenu(group, at)));
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.events.groupMenu(group, event);
    });
    return row;
  }

  private terminalRow(terminal: number, name: string, place: Place | undefined, active: boolean, groups: Groups): HTMLElement {
    const row = element('div', 'terminal-row');
    row.classList.toggle('active', active);
    const choose = element('button', 'choose');
    choose.dataset.key = `terminal-${terminal}`;
    if (active) choose.ariaCurrent = 'true';
    choose.append(element('span', 'label', name), element('span', 'place', place ? describe(place) : ''));
    choose.addEventListener('click', () => this.events.select(terminal));
    row.append(choose, this.menuButton(name, `menu-${terminal}`, (at) => this.events.terminalMenu(terminal, at)));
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

  private menuButton(name: string, key: string, open: (at: { x: number; y: number }) => void): HTMLElement {
    const button = iconButton('more', `Menu of ${name}`);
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

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}
