/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

// The interface's one way to the host. src/host/preload.ts puts the bridge in the page; the host shares only the types.

/** The terminal that another is opened from, and the directory its shell last reported, as it reported it. */
export type Origin = { id: number; reported?: string };

/** Where a terminal starts: where another is, or in a directory, if it is still there. */
export type Start = Origin | { directory: string };

/** Where a terminal is: the name of its directory, and the repository that is in, with the branch or the commit. */
export type Place = { directory: string; repository: { name: string; branch: string | null } | null };

/** A shell that a terminal can start. */
export type Shell = { id: string; name: string };

/** The config file: its values, or why it could not be read. */
export type Config = { path: string; values: Record<string, unknown>; error?: string };

/** How a tiled group arranges its terminals, each by its place in the group. */
type SavedTiles = number | { down: boolean; parts: { node: SavedTiles; share: number }[] };

/** The groups and terminals that the next instance on a directory comes back with. */
export type Layout<Terminal = SavedTerminal> = {
  /** The place of the selected group. */
  selected: number;
  groups: {
    name: string;
    color: { name: string; light: string; dark: string };
    /** The place of the terminal selected last. */
    focused: number;
    /** Null in tabbed mode. */
    tiles: SavedTiles | null;
    terminals: Terminal[];
  }[];
};

/** The name that the user gave a terminal, the id of its shell, and its directory. */
export type SavedTerminal = { name: string; shell: string; directory: string };
/** A terminal that is open; the host finds its directory. */
export type OpenTerminal = { name: string; shell: string; origin: Origin };

/** The page numbers its terminals, and names one by its number in each call. */
export interface Host {
  readonly platform: 'win32' | 'darwin' | 'linux';
  /** The full path of the directory this instance is on. */
  readonly directory: string;
  /** Whether it runs as administrator, on Windows. */
  readonly elevated: boolean;
  /** The name that its first group gets: that of the repository it is in, else its own. */
  readonly groupName: string;
  /** The config file as it was when the window opened. */
  readonly config: Config;
  /** The layout saved for the directory, or null for none. One that could not be read is at the path `setAside`. */
  readonly saved: { layout: Layout | null; setAside?: string };
  /** Says what the groups and terminals are now; null when the last one has closed, and there is nothing to come back. */
  keepLayout(layout: Layout<OpenTerminal> | null): Promise<void>;
  /** Clears the saved layout, and saves none for the rest of this instance. */
  forgetLayout(): Promise<void>;
  /** Hears of each change to the config file. */
  onConfigChanged(listener: (config: Config) => void): void;
  /** Changes keys of the config file, for every instance, and takes out those that are null. */
  setConfig(changes: Record<string, unknown>): Promise<void>;
  /** Opens the config file in the program that the system has for it. */
  openConfig(): Promise<void>;
  /** Hears of a release that is newer than this ChamTerm, which only the check for updates finds; null when that is turned off. */
  onNewerVersion(listener: (version: string | null) => void): void;
  /** The shells installed on this machine, the default one first. */
  shells(): Promise<Shell[]>;
  /**
   * Starts a terminal's shell, in the directory given or that of the terminal given, or else in the instance's: the
   * shell with the id given, or the default one when there is none with it. Gives the shell, and rejects when it cannot
   * be started.
   */
  startTerminal(id: number, cols: number, rows: number, from?: Start, shell?: string): Promise<Shell>;
  /** Says where each of the terminals is, in the same order. */
  placesOf(terminals: Origin[]): Promise<Place[]>;
  /** How many of the terminals run a program other than their shell. */
  countBusy(ids: number[]): Promise<number>;
  /** Ends a terminal's shell and the programs in it. */
  closeTerminal(id: number): void;
  /** Hears that a terminal's shell has ended on its own. */
  onTerminalEnded(id: number, listener: () => void): void;
  writeTerminal(id: number, data: string | Uint8Array): void;
  resizeTerminal(id: number, cols: number, rows: number): void;
  /** Hears a shell's output, as UTF-8 bytes that can end inside a character. */
  onTerminalOutput(id: number, listener: (bytes: Uint8Array) => void): void;
  /** Says how many bytes of output the terminal has processed, which lets the shell go on when it waits. */
  terminalOutputTaken(id: number, bytes: number): void;
  /** The text on the clipboard, empty for none, and whether it has an image. */
  readClipboard(): Promise<{ text: string; image: boolean }>;
  copyText(text: string): Promise<void>;
  /**
   * Shows a desktop notification about a terminal, in place of the last one about it, unless the window is focused.
   * Resolves with what became of it: `shown`, or why not.
   */
  notify(id: number, title: string, text: string): Promise<string>;
  /** Hears which terminal a notification was about that the user clicked; the window comes to the front by itself. */
  onNotificationClicked(listener: (id: number) => void): void;
  /** Opens an http or https link in the default browser, and rejects any other. */
  openLink(url: string): Promise<void>;
}

declare global {
  interface Window {
    readonly chamterm: Host;
  }
}
