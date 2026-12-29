import { GroupControl } from './group-control.ts';
import { type Group, Groups } from './groups.ts';
import type { Host, Origin, Place } from './host.ts';
import { keyAction } from './keys.ts';
import { confirm, openMenu } from './menu.ts';
import { SideBar } from './side-bar.ts';
import { TabBar } from './tab-bar.ts';
import { Terminal } from './terminal.ts';
import { windowTitle } from './window-title.ts';

/** How often the group control looks where the terminals are, for shells that do not say when they move. */
const LOOK_MS = 5000;

/** The instance's groups and terminals in the page: the nav bar and its pane, the tab bar, and the selected terminal. */
export class Workspace {
  readonly groups = new Groups();
  readonly sideBar: SideBar;
  private readonly terminals = new Map<number, Terminal>();
  private readonly places = new Map<number, Place>();
  private readonly tabBar: TabBar;
  private readonly control: GroupControl;
  private readonly view: HTMLElement;
  private looking = false;
  private lookAgain = false;
  private lastId = 0;

  constructor(parts: { nav: HTMLElement; pane: HTMLElement; tabs: HTMLElement; view: HTMLElement }, private readonly host: Host) {
    this.view = parts.view;
    this.tabBar = new TabBar(parts.tabs, {
      select: (terminal) => this.select(terminal),
      close: (terminal) => this.close(terminal),
      open: () => this.open(),
      menu: (terminal, at) => this.terminalMenu(terminal, at),
    });
    this.control = new GroupControl({
      select: (terminal) => this.select(terminal),
      move: (terminal, to) => this.move(terminal, to),
      openGroup: () => void this.openGroup(),
      groupMenu: (group, at) => this.groupMenu(group, at),
      terminalMenu: (terminal, at) => this.terminalMenu(terminal, at),
    });
    this.sideBar = new SideBar(parts.nav, parts.pane, () => this.paneChanged());
    setInterval(() => void this.look(), LOOK_MS);
    // Before the terminal has the key, which would send it to the program too.
    window.addEventListener('keydown', (event) => {
      const action = keyAction(event, host.platform);
      if (action === null) return;
      event.preventDefault();
      event.stopPropagation();
      // A key held down acts once, not again and again.
      if (event.repeat) return;
      if (action === 'new') this.open();
      else if (action === 'close') this.close(this.groups.active!);
      else if (action === 'new group') void this.openGroup();
      else if (action === 'groups pane') this.sideBar.toggle('groups');
      else this.select(this.groups.terminals[action.select]);
    }, { capture: true });
  }

  /** The selected terminal. */
  get active(): Terminal | undefined {
    return this.groups.active === null ? undefined : this.terminals.get(this.groups.active);
  }

  /** Opens the first terminal, in the first group. */
  start(): Terminal {
    return this.add((id) => this.groups.create(id, this.host.groupName));
  }

  /** Opens a terminal in a group, the selected one unless another is given, and selects it. */
  open(group?: Group): Terminal {
    const from = this.terminals.get(group?.terminals.at(-1) ?? -1) ?? this.active;
    return this.add((id) => this.groups.open(id, group), from?.origin);
  }

  /** Opens a terminal in a new group, named for the repository or the directory of the selected terminal. */
  async openGroup(): Promise<Terminal> {
    const from = this.active?.origin;
    const [place] = from ? await this.host.placesOf([from]) : [];
    return this.add((id) => this.groups.create(id, place?.repository?.name ?? place?.directory ?? this.host.groupName), from);
  }

  select(id: number | undefined): void {
    this.groups.select(id);
    this.show();
  }

  /** Moves a terminal to another group; its shell knows nothing of it. */
  move(id: number, to: Group): void {
    this.groups.move(id, to);
    this.show();
  }

  /** Closes a terminal and ends its shell. The window closes with the last one. */
  close(id: number): void {
    this.host.closeTerminal(id);
    this.remove(id);
  }

  /** Closes a group and its terminals, once the user agrees when a program runs in one. */
  async closeGroup(group: Group): Promise<void> {
    const busy = await this.host.countBusy(group.terminals);
    const what = busy === 1 ? 'A program is still running in it, and ends' : `Programs are still running in ${busy} of its terminals, and end`;
    if (busy === 0 || await confirm(`Close ${group.name}?`, `${what} when the group closes.`, 'Close group')) {
      while (group.terminals[0] !== undefined) this.close(group.terminals[0]);
    }
    this.active?.xterm.focus();
  }

  private groupMenu(group: Group, at: { x: number; y: number }): void {
    const { length } = group.terminals;
    openMenu(group.name, at, [
      { name: group.name, rename: (name) => { this.groups.rename(group, name); this.label(); } },
      { color: group.color, recolor: (color) => { group.color = color; this.label(); } },
      { label: 'New terminal in this group', run: () => this.open(group) },
      { label: `Close group (${length} ${length === 1 ? 'terminal' : 'terminals'})`, run: () => void this.closeGroup(group) },
    ], () => this.active?.xterm.focus());
  }

  private terminalMenu(id: number, at: { x: number; y: number }): void {
    const terminal = this.terminals.get(id);
    if (!terminal) return;
    openMenu(terminal.name, at, [
      { name: terminal.givenName, placeholder: terminal.ownName, rename: (name) => { terminal.givenName = name; this.label(); } },
      { label: 'Close terminal', run: () => this.close(id) },
    ], () => this.active?.xterm.focus());
  }

  private add(place: (id: number) => void, from?: Origin): Terminal {
    const id = ++this.lastId;
    place(id);
    const element = document.createElement('div');
    element.className = 'pane';
    this.view.append(element);
    this.hideOthers(id);
    this.terminals.set(id, new Terminal(id, element, this.host, () => this.label(), () => void this.look(), from));
    this.host.onTerminalEnded(id, () => this.remove(id));
    this.show();
    return this.terminals.get(id)!;
  }

  private remove(id: number): void {
    const terminal = this.terminals.get(id);
    if (!terminal) return;
    this.terminals.delete(id);
    this.places.delete(id);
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
    void this.look();
    active.xterm.focus();
  }

  private paneChanged(): void {
    // Called first while the side bar is made, before there is a terminal.
    if (!this.active) return;
    this.label();
    void this.look();
    this.active.xterm.focus();
  }

  /** Shows the names and colors, and the groups, as they are now. */
  private label(): void {
    const name = (id: number) => this.terminals.get(id)?.name ?? '';
    this.tabBar.show(this.groups, name);
    const active = this.groups.active === null ? undefined : this.groups.groupOf(this.groups.active);
    document.title = windowTitle(this.host.directory, active ? this.groups.list.indexOf(active) + 1 : 1);
    if (this.sideBar.open === 'groups') {
      this.control.attach(this.sideBar.content);
      this.control.show(this.groups, name, (id) => this.places.get(id));
    } else if (this.sideBar.open === 'options') this.sideBar.content.replaceChildren('There are no options yet.');
  }

  /** Finds where each terminal is, while the group control shows it; one look at a time. */
  private async look(): Promise<void> {
    if (this.sideBar.open !== 'groups') return;
    this.lookAgain = true;
    if (this.looking) return;
    this.looking = true;
    try {
      while (this.lookAgain) {
        this.lookAgain = false;
        const terminals = [...this.terminals.values()];
        const places = await this.host.placesOf(terminals.map(({ origin }) => origin));
        for (const [i, { id }] of terminals.entries()) if (this.terminals.has(id)) this.places.set(id, places[i]!);
      }
    } finally {
      this.looking = false;
    }
    this.label();
  }
}
