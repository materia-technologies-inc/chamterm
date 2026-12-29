import { Groups } from './groups.ts';
import type { Host } from './host.ts';
import { tabAction } from './keys.ts';
import { TabBar } from './tab-bar.ts';
import { Terminal } from './terminal.ts';
import { windowTitle } from './window-title.ts';

/** The instance's groups and terminals in the page: the tab bar, and the selected terminal below it. */
export class Workspace {
  readonly groups = new Groups();
  private readonly terminals = new Map<number, Terminal>();
  private readonly tabBar: TabBar;
  private lastId = 0;

  constructor(bar: HTMLElement, private readonly view: HTMLElement, private readonly host: Host) {
    this.tabBar = new TabBar(bar, {
      select: (terminal) => this.select(terminal),
      close: (terminal) => this.close(terminal),
      open: () => this.open(),
    });
    // Before the terminal has the key, which would send it to the program too.
    window.addEventListener('keydown', (event) => {
      const action = tabAction(event, host.platform);
      if (action === null) return;
      event.preventDefault();
      event.stopPropagation();
      // A key held down opens or closes one terminal, not one after the other.
      if (event.repeat) return;
      if (action === 'new') this.open();
      else if (action === 'close') this.close(this.groups.active!);
      else this.select(this.groups.terminals[action.select]);
    }, { capture: true });
  }

  /** The selected terminal. */
  get active(): Terminal | undefined {
    return this.groups.active === null ? undefined : this.terminals.get(this.groups.active);
  }

  /** Opens a terminal in the selected one's group and directory, and selects it. */
  open(): Terminal {
    return this.add((id) => this.groups.open(id));
  }

  /** Opens a terminal in a new group, which has the name of the instance's directory. */
  openGroup(): Terminal {
    return this.add((id) => this.groups.create(id, this.host.directory));
  }

  select(id: number | undefined): void {
    this.groups.select(id);
    this.show();
  }

  /** Closes a terminal and ends its shell. The window closes with the last one. */
  close(id: number): void {
    this.host.closeTerminal(id);
    this.remove(id);
  }

  private add(place: (id: number) => void): Terminal {
    const from = this.active?.origin;
    const id = ++this.lastId;
    place(id);
    const element = document.createElement('div');
    element.className = 'pane';
    this.view.append(element);
    this.hideOthers(id);
    this.terminals.set(id, new Terminal(id, element, this.host, () => this.label(), from));
    this.host.onTerminalEnded(id, () => this.remove(id));
    this.show();
    return this.terminals.get(id)!;
  }

  private remove(id: number): void {
    const terminal = this.terminals.get(id);
    if (!terminal) return;
    this.terminals.delete(id);
    this.groups.close(id);
    if (this.groups.active === null) {
      window.close();
      return;
    }
    this.show();
    terminal.dispose();
  }

  private hideOthers(id: number): void {
    for (const [other, { element }] of this.terminals) element.hidden = other !== id;
  }

  private show(): void {
    const { active } = this;
    if (!active) return;
    this.hideOthers(active.id);
    active.shown();
    this.label();
    active.xterm.focus();
  }

  private label(): void {
    this.tabBar.show(this.groups, (id) => this.terminals.get(id)?.name ?? '');
    const name = this.active?.name;
    if (name) document.title = windowTitle(name);
  }
}
