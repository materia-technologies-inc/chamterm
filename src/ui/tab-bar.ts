import type { CwIconButton, CwSecondaryTab, CwTabs } from '@materia-technologies-inc/chameleon-components-web';
import type { Groups } from './groups.ts';
import { iconButton } from './icons.ts';
import { paint } from './menu.ts';

export type TabBarEvents = { select(terminal: number): void; close(terminal: number): void; open(): void; menu(terminal: number, at: { x: number; y: number }): void };

type Tab = { element: CwSecondaryTab; label: HTMLElement; close: CwIconButton };

/** The bar with a tab for each terminal, and the color of each group in a line above its tabs. */
export class TabBar {
  private readonly tabs = document.createElement('cw-tabs') as CwTabs;
  private readonly byTerminal = new Map<number, Tab>();
  private active: CwSecondaryTab | undefined;

  constructor(bar: HTMLElement, private readonly events: TabBarEvents) {
    this.tabs.setAttribute('aria-label', 'Terminals');
    const add = iconButton('add', 'New terminal');
    add.classList.add('new-terminal');
    add.addEventListener('click', () => events.open());
    bar.append(this.tabs, add);
  }

  /** Makes the tabs those of `groups`. */
  show(groups: Groups, name: (terminal: number) => string): void {
    const { terminals } = groups;
    for (const [terminal, { element }] of this.byTerminal) {
      if (terminals.includes(terminal)) continue;
      element.remove();
      this.byTerminal.delete(terminal);
    }
    let at = 0;
    for (const group of groups.list) {
      for (const [i, terminal] of group.terminals.entries()) {
        const { element, label, close } = this.tabOf(terminal);
        paint(element, group.color);
        element.classList.toggle('first-of-group', i === 0);
        const text = name(terminal);
        if (label.textContent !== text) label.textContent = text;
        // The label can be cut short, and the group's name is nowhere else in the bar.
        element.title = `${text}\n${group.name}`;
        close.setAttribute('aria-label', `Close ${text}`);
        if (this.tabs.children[at] !== element) this.tabs.insertBefore(element, this.tabs.children[at] ?? null);
        at++;
      }
    }
    const active = groups.active === null ? undefined : this.byTerminal.get(groups.active)?.element;
    if (active) void this.select(active);
  }

  /** The bar knows a new tab only once the tab has drawn itself, and until then selects another in its place. */
  private async select(tab: CwSecondaryTab): Promise<void> {
    this.active = tab;
    await tab.updateComplete;
    if (this.active !== tab || this.tabs.activeTab === tab) return;
    this.tabs.activeTab = tab;
  }

  private tabOf(terminal: number): Tab {
    const existing = this.byTerminal.get(terminal);
    if (existing) return existing;
    const element = document.createElement('cw-secondary-tab') as CwSecondaryTab;
    const content = document.createElement('span');
    content.className = 'tab';
    const dot = document.createElement('span');
    dot.className = 'dot';
    const label = document.createElement('span');
    label.className = 'label';
    const close = iconButton('close', 'Close');
    // The keyboard closes the selected terminal; the button is not a stop of its own inside a tab.
    close.buttonTabIndex = '-1';
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      this.events.close(terminal);
    });
    content.append(dot, label, close);
    element.append(content);
    element.addEventListener('click', () => this.events.select(terminal));
    element.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.events.menu(terminal, event);
    });
    const tab = { element, label, close };
    this.byTerminal.set(terminal, tab);
    return tab;
  }
}
