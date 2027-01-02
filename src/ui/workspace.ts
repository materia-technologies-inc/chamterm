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

import { type Finish, type Mark, notificationFor } from './activity.ts';
import { GroupControl } from './group-control.ts';
import { type Group, Groups } from './groups.ts';
import type { Config, Host, Place, Shell, Start } from './host.ts';
import { keyAction } from './keys.ts';
import { confirm, openMenu } from './menu.ts';
import { iconButton } from './icons.ts';
import { defaultShell, offeredShells, type Options, readOptions } from './options.ts';
import { OptionsPane } from './options-pane.ts';
import { SideBar } from './side-bar.ts';
import { TabBar } from './tab-bar.ts';
import { Terminal } from './terminal.ts';
import { TiledView } from './tiled-view.ts';
import type { Direction, Side } from './tiles.ts';
import { windowTitle } from './window-title.ts';

/** How often the group control looks where the terminals are, for shells that do not say when they move. */
const LOOK_MS = 5000;

/** The instance's groups and terminals in the page: the nav bar and its pane, the tab bar, and the terminals in view. */
export class Workspace {
  readonly groups = new Groups();
  readonly sideBar: SideBar;
  private readonly terminals = new Map<number, Terminal>();
  private readonly places = new Map<number, Place>();
  private readonly tabBar: TabBar;
  private readonly control: GroupControl;
  private readonly view: TiledView;
  private readonly optionsPane: OptionsPane;
  private readonly notice: HTMLElement;
  private options: Options;
  private readonly defaults: Options;
  private shells: Shell[] = [];
  private config: Config;
  /** What the notice says: what is wrong with the config file and with the saved layout, and which newer version there is. */
  private notices: { config: string[]; layout: string; version: string } = { config: [], layout: '', version: '' };
  /** The layout that the host has, as text. */
  private kept = '';
  private looking = false;
  private lookAgain = false;
  private lastId = 0;

  constructor(parts: { nav: HTMLElement; pane: HTMLElement; tabs: HTMLElement; notice: HTMLElement; view: HTMLElement }, private readonly host: Host) {
    this.config = host.config;
    this.notice = parts.notice;
    this.options = readOptions(this.config.values, host.platform).options;
    this.defaults = readOptions({}, host.platform).options;
    this.groups.colors = this.options.groupColors;
    this.view = new TiledView(parts.view, {
      arranged: () => this.keep(),
      select: (terminal) => { if (terminal !== this.groups.active) this.select(terminal); },
      menu: (terminal, at) => this.terminalMenu(terminal, at),
      contextMenu: (terminal, at) => this.contextMenu(terminal, at),
    }, host.platform === 'darwin');
    this.tabBar = new TabBar(parts.tabs, {
      select: (terminal) => this.select(terminal),
      close: (terminal) => this.close(terminal),
      open: () => this.open(),
      shellMenu: (at) => void this.shellMenu(at),
      menu: (terminal, at) => this.terminalMenu(terminal, at),
      selectGroup: (group) => this.select(group.focused),
      closeGroup: (group) => void this.closeGroup(group),
      groupMenu: (group, at) => this.groupMenu(group, at),
    });
    this.control = new GroupControl({
      select: (terminal) => this.select(terminal),
      move: (terminal, to) => this.move(terminal, to),
      openGroup: () => void this.openGroup(),
      groupMenu: (group, at) => this.groupMenu(group, at),
      terminalMenu: (terminal, at) => this.terminalMenu(terminal, at),
    });
    this.optionsPane = new OptionsPane({
      set: (changes) => { host.setConfig(changes).catch((error: Error) => this.warn([reason(error)])); },
      openFile: () => this.openConfig(),
      forgetLayout: () => void this.forgetLayout(),
    });
    this.sideBar = new SideBar(parts.nav, parts.pane, () => this.paneChanged());
    host.onConfigChanged((config) => this.configure(config));
    host.onNewerVersion((version) => {
      this.notices.version = version ?? '';
      this.showNotices();
    });
    host.onNotificationClicked((id) => this.select(id));
    setInterval(() => void this.look(), LOOK_MS);
    // Before the terminal has the key, which would send it to the program too.
    window.addEventListener('keydown', (event) => {
      // A field of the Options pane takes a key to set it.
      if ((event.target as Element).closest?.('input.key')) return;
      const action = keyAction(event, this.options.bindings);
      // In a tabbed group no terminal is beside another, and the key is the program's.
      if (action === null || typeof action === 'object' && 'focus' in action && !this.activeGroup?.tiles) return;
      // In a text field, copy and paste are the field's. With no text selected, Ctrl+C interrupts the program.
      const { active } = this;
      if ((action === 'copy' || action === 'paste') && !active?.element.contains(document.activeElement)) return;
      if (action === 'copy' && !active?.xterm.hasSelection()) return;
      event.preventDefault();
      event.stopPropagation();
      // A key held down acts once, not again and again.
      if (event.repeat) return;
      if (action === 'new') this.open();
      else if (action === 'close') this.close(this.groups.active!);
      else if (action === 'new group') void this.openGroup();
      else if (action === 'groups pane') this.sideBar.toggle('groups');
      else if (action === 'copy') void this.copy();
      else if (action === 'paste') void active?.paste();
      else if ('split' in action) this.split(action.split);
      else if ('focus' in action) this.focusNext(action.focus);
      else this.select(this.groups.tabs[action.select]?.terminal);
    }, { capture: true });
    // From the Edit menu on macOS.
    parts.view.addEventListener('paste', (event) => {
      event.preventDefault();
      event.stopPropagation();
      void this.active?.paste();
    }, { capture: true });
  }

  /** Takes the options of the config file, for the terminals that are open too. */
  private configure(config: Config): void {
    this.config = config;
    this.options = readOptions(config.values, this.host.platform).options;
    this.groups.colors = this.options.groupColors;
    for (const terminal of this.terminals.values()) terminal.options = this.options;
    void this.check();
    this.label();
  }

  /** Says what is wrong with the config file. */
  private async check(): Promise<void> {
    const { config, options } = this;
    if (config.error !== undefined) return this.warn([config.error]);
    const { problems } = readOptions(config.values, this.host.platform);
    if (options.shell) {
      this.shells = await this.host.shells();
      if (config !== this.config) return;
      if (!this.shells.some(({ id }) => id === options.shell)) problems.push(`default-shell is ${JSON.stringify(options.shell)}, which is not installed; the shells here are ${this.shells.map(({ id }) => id).join(', ')}`);
    }
    this.warn(problems);
  }

  /** Shows problems with the config file above the terminals; none takes them away. */
  private warn(problems: string[]): void {
    this.notices.config = problems;
    this.showNotices();
  }

  private showNotices(): void {
    const { config, layout, version } = this.notices;
    this.notice.hidden = config.length === 0 && !layout && !version;
    const text = [layout, config.length ? `config.toml: ${config.join('; ')}.` : '', version ? `ChamTerm ${version} is available.` : ''].filter(Boolean).join(' ');
    const parts: HTMLElement[] = [Object.assign(document.createElement('span'), { textContent: text, title: config.length ? this.config.path : '' })];
    if (config.length) {
      const open = Object.assign(document.createElement('button'), { textContent: 'Open config.toml' });
      open.addEventListener('click', () => this.openConfig());
      parts.push(open);
    }
    if (version) {
      const page = Object.assign(document.createElement('button'), { textContent: 'Open its page' });
      page.addEventListener('click', () => void this.host.openLink(`https://github.com/materia-technologies-inc/chamterm/releases/tag/v${version}`));
      parts.push(page);
    }
    const close = iconButton('close', 'Close the notice');
    close.addEventListener('click', () => {
      this.notice.hidden = true;
      this.notices.layout = '';
      this.notices.version = '';
      this.active?.xterm.focus();
    });
    this.notice.replaceChildren(...parts, close);
  }

  private openConfig(): void {
    this.host.openConfig().catch((error: Error) => this.warn([reason(error)]));
  }

  private async copy(): Promise<void> {
    const { active } = this;
    await active?.copy();
    // The next Ctrl+C interrupts the program again.
    if (this.host.platform !== 'darwin') active?.xterm.clearSelection();
  }

  /** The selected terminal. */
  get active(): Terminal | undefined {
    return this.groups.active === null ? undefined : this.terminals.get(this.groups.active);
  }

  private get activeGroup(): Group | undefined {
    return this.groups.active === null ? undefined : this.groups.groupOf(this.groups.active);
  }

  /** Opens the groups and terminals of the saved layout, or the first terminal in the first group. Returns the selected one. */
  start(): Terminal {
    const { layout, setAside } = this.host.saved;
    if (setAside) this.notices.layout = `The saved layout of this directory could not be read, and is set aside as ${setAside}.`;
    void this.check();
    if (!layout) return this.add((id) => this.groups.create(id, this.host.groupName));
    const saved = this.groups.restore(layout, () => ++this.lastId);
    const elements = new Map([...saved.keys()].map((id) => [id, this.view.add(id)]));
    // The selected one last: a page keeps the 16 latest WebGL contexts.
    const last = <T>(list: readonly T[], one: T) => [...list.filter((each) => each !== one), one];
    for (const group of last(this.groups.list, this.activeGroup!)) {
      for (const id of last(group.terminals, group.focused)) {
        // In view, so that it starts with its size.
        this.view.show(group, id);
        const { name, shell, directory } = saved.get(id)!;
        this.make(id, elements.get(id)!, { directory }, shell || undefined).givenName = name;
      }
    }
    this.show();
    return this.active!;
  }

  /** Has the host keep the layout for the next instance here, when it has changed. */
  private keep(): void {
    const layout = this.groups.layout((id) => this.terminals.get(id)!.described);
    const text = JSON.stringify(layout);
    if (text === this.kept) return;
    this.kept = text;
    void this.host.keepLayout(layout);
  }

  private async forgetLayout(): Promise<void> {
    const text = 'The next ChamTerm in this directory starts with one group and one terminal. What is open now stays open, and is not saved when this window closes.';
    if (await confirm('Forget the saved layout?', text, 'Forget layout')) await this.host.forgetLayout();
    this.active?.xterm.focus();
  }

  /** Opens a terminal in a group, the selected one unless another is given, and selects it. It has the default shell unless one is given. */
  open(group?: Group, shell?: string): Terminal {
    const from = this.terminals.get((group?.tiles ? group.focused : group?.terminals.at(-1)) ?? -1) ?? this.active;
    return this.add((id) => this.groups.open(id, group, this.view.roomierSide(group ?? this.activeGroup)), from?.origin, shell);
  }

  /** Splits the selected terminal, with a new one beside or below it. A tabbed group becomes a tiled one for it. */
  split(side: Side): void {
    const { active, activeGroup: group } = this;
    if (!active || !group) return;
    this.groups.tile(group, true);
    this.add((id) => this.groups.open(id, group, side), active.origin);
  }

  /** Puts a group in tiled or tabbed mode; its terminals go on. */
  tile(group: Group, tiled: boolean): void {
    this.groups.tile(group, tiled);
    this.show();
  }

  private focusNext(direction: Direction): void {
    this.select(this.activeGroup?.tiles?.neighbor(this.groups.active!, direction));
  }

  /** Opens a terminal in a new group, named for the repository or the directory of the selected terminal. */
  async openGroup(shell?: string): Promise<Terminal> {
    const from = this.active?.origin;
    const [place] = from ? await this.host.placesOf([from]) : [];
    return this.add((id) => this.groups.create(id, place?.repository?.name ?? place?.directory ?? this.host.groupName), from, shell);
  }

  select(id: number | undefined): void {
    this.groups.select(id);
    this.show();
  }

  /** Moves a terminal to another group; its shell knows nothing of it. */
  move(id: number, to: Group): void {
    this.groups.move(id, to, this.view.roomierSide(to));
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

  /** The menu beside +, with the shells of this machine (requirements 6.5). */
  private async shellMenu(at: { x: number; y: number }): Promise<void> {
    this.shells = await this.host.shells();
    const chosen = defaultShell(this.shells, this.options);
    let inNewGroup = false;
    openMenu('New terminal', at, [
      ...offeredShells(this.shells, this.options).map((shell) => ({
        label: shell === chosen ? `${shell.name} (default)` : shell.name,
        run: () => { if (inNewGroup) void this.openGroup(shell.id); else this.open(undefined, shell.id); },
      })),
      'line',
      { check: 'In a new group', checked: false, toggle: (checked) => { inNewGroup = checked; } },
    ], () => this.active?.xterm.focus());
  }

  private groupMenu(group: Group, at: { x: number; y: number }): void {
    const { length } = group.terminals;
    openMenu(group.name, at, [
      { name: group.name, rename: (name) => { this.groups.rename(group, name); this.label(); } },
      { color: group.color, colors: this.groups.colors, recolor: (color) => { group.color = color; this.label(); } },
      { choices: ['Tabbed', 'Tiled'], chosen: group.tiles ? 'Tiled' : 'Tabbed', choose: (mode) => this.tile(group, mode === 'Tiled') },
      { label: 'New terminal in this group', run: () => this.open(group) },
      { label: `Close group (${length} ${length === 1 ? 'terminal' : 'terminals'})`, run: () => void this.closeGroup(group) },
    ], () => this.active?.xterm.focus());
  }

  private terminalMenu(id: number, at: { x: number; y: number }): void {
    const terminal = this.terminals.get(id);
    if (!terminal) return;
    openMenu(terminal.name, at, [
      { name: terminal.givenName || terminal.ownName, placeholder: terminal.ownName, rename: (name) => { terminal.givenName = name; this.label(); } },
      { label: 'Close terminal', run: () => this.close(id) },
    ], () => this.active?.xterm.focus());
  }

  /** The menu of a right-click in a terminal (requirements 6.8). */
  private contextMenu(id: number, at: { x: number; y: number }): void {
    this.select(id);
    const { active: terminal, activeGroup } = this;
    if (!terminal) return;
    const others = this.groups.list.filter((group) => group !== activeGroup);
    openMenu(terminal.name, at, [
      { label: 'Copy', disabled: !terminal.xterm.hasSelection(), run: () => void this.copy() },
      { label: 'Paste', run: () => void terminal.paste() },
      { label: 'Select All', run: () => terminal.xterm.selectAll() },
      'line',
      { label: 'Split Right', run: () => this.split('right') },
      { label: 'Split Down', run: () => this.split('down') },
      { label: 'Move to Group', items: others.map((group) => ({ label: group.name, color: group.color, run: () => this.move(id, group) })) },
      'line',
      { label: 'Close Terminal', run: () => this.close(id) },
    ], () => this.active?.xterm.focus());
  }

  private add(place: (id: number) => void, from?: Start, shell?: string): Terminal {
    const id = ++this.lastId;
    place(id);
    const element = this.view.add(id);
    // Before the terminal starts, so that it starts with its size.
    this.view.show(this.activeGroup!, id);
    const terminal = this.make(id, element, from, shell);
    this.show();
    return terminal;
  }

  /** Starts a terminal in its element, which is in view. */
  private make(id: number, element: HTMLElement, from?: Start, shell?: string): Terminal {
    const terminal = new Terminal(id, element, this.host, {
      renamed: () => this.label(),
      moved: () => {
        this.keep();
        void this.look();
      },
      marked: () => this.label(),
      finished: (finish) => this.notify(id, finish),
    }, this.options, from, shell);
    this.terminals.set(id, terminal);
    this.host.onTerminalEnded(id, () => this.ended(id));
    return terminal;
  }

  /** The shell has ended on its own. Its tab goes; a tiled group's stays, and shows it. */
  private ended(id: number): void {
    const group = this.groups.groupOf(id);
    this.terminals.get(id)?.activity.finish('exit');
    this.remove(id);
    if (group?.tiles) this.terminals.get(group.focused)?.activity.missed();
    if (this.active) this.label();
  }

  /** A desktop notification, which the host shows only while the window is not focused. */
  private notify(id: number, finish: Finish): void {
    const text = this.options.notifications ? notificationFor(finish, this.options.notifyAfter * 1000) : null;
    const group = this.groups.groupOf(id);
    if (text === null || !group) return;
    void this.host.notify(id, `${this.terminals.get(id)?.name} (${group.name})`, text).then((outcome) => console.info(`ChamTerm notification: ${outcome}`));
  }

  /** What the tab with a terminal shows: for a tiled group, the mark that matters most of those inside. */
  private mark(group: Group, terminal: number): Mark | null {
    const marks = (group.tiles ? group.terminals : [terminal]).map((id) => this.terminals.get(id)?.activity.mark);
    return (['blocked', 'finished', 'working'] as const).find((mark) => marks.includes(mark)) ?? null;
  }

  private remove(id: number): void {
    const terminal = this.terminals.get(id);
    if (!terminal) return;
    this.terminals.delete(id);
    this.places.delete(id);
    this.groups.close(id);
    if (this.groups.active === null) {
      void this.host.keepLayout(null).finally(() => window.close());
      return;
    }
    this.show();
    terminal.dispose();
    this.view.remove(id);
  }

  private show(): void {
    const { active, activeGroup } = this;
    if (!active || !activeGroup) return;
    for (const id of this.view.show(activeGroup, active.id)) this.terminals.get(id)?.shown();
    for (const [id, terminal] of this.terminals) terminal.visible = id === active.id || activeGroup.tiles !== null && activeGroup.terminals.includes(id);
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
    if (this.sideBar.open === 'options') void this.host.shells().then((shells) => { this.shells = shells; this.label(); });
  }

  /** Shows the names and colors, and the groups, as they are now. */
  private label(): void {
    this.keep();
    const name = (id: number) => this.terminals.get(id)?.name ?? '';
    this.tabBar.show(this.groups, name, (group, terminal) => this.mark(group, terminal), this.options.numbersOnTabs);
    const active = this.activeGroup;
    if (active) this.view.label(active, name);
    document.title = windowTitle(this.host.directory, active ? this.groups.list.indexOf(active) + 1 : 1, this.host.elevated);
    if (this.sideBar.open === 'groups') {
      this.control.attach(this.sideBar.content);
      this.control.show(this.groups, name, (id) => this.places.get(id), this.options.numbersInList);
    } else if (this.sideBar.open === 'options') {
      this.optionsPane.attach(this.sideBar.content);
      this.optionsPane.show(this.options, this.shells, this.defaults);
    }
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

/** Why the host refused, without what Electron puts before it. */
const reason = (error: Error) => error.message.replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '').split('\n')[0]!;
