import type { CwIconButton, CwSecondaryTab, CwTabs } from '@materia-technologies-inc/chameleon-components-web';
import type { Groups } from './groups.ts';

// Material Symbols' "close" and "add", drawn here because the icon font would have to be fetched or bundled whole.
const CLOSE = 'M6.4 19 5 17.6 10.6 12 5 6.4 6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4z';
const ADD = 'M11 13H5v-2h6V5h2v6h6v2h-6v6h-2z';

export type TabBarEvents = { select(terminal: number): void; close(terminal: number): void; open(): void };

type Tab = { element: CwSecondaryTab; label: HTMLElement; close: CwIconButton };

/** The bar with a tab for each terminal, and the color of each group in a line above its tabs. */
export class TabBar {
  private readonly tabs = document.createElement('cw-tabs') as CwTabs;
  private readonly byTerminal = new Map<number, Tab>();
  private active: CwSecondaryTab | undefined;

  constructor(bar: HTMLElement, private readonly events: TabBarEvents) {
    this.tabs.setAttribute('aria-label', 'Terminals');
    const add = iconButton(ADD, 'New terminal');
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
        element.style.setProperty('--group-light', group.color.light);
        element.style.setProperty('--group-dark', group.color.dark);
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
    const close = iconButton(CLOSE, 'Close');
    // The keyboard closes the selected terminal; the button is not a stop of its own inside a tab.
    close.buttonTabIndex = '-1';
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      this.events.close(terminal);
    });
    content.append(dot, label, close);
    element.append(content);
    element.addEventListener('click', () => this.events.select(terminal));
    const tab = { element, label, close };
    this.byTerminal.set(terminal, tab);
    return tab;
  }
}

function iconButton(path: string, name: string): CwIconButton {
  const button = document.createElement('cw-icon-button') as CwIconButton;
  button.type = 'button';
  button.variant = 'standard';
  button.setAttribute('size', 'xsmall');
  // Else a click next to the button, on the label, would count for the button.
  button.setAttribute('touch-target', 'none');
  button.setAttribute('aria-label', name);
  button.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
  return button;
}
