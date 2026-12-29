// The interface's one way to the host. src/host/preload.ts puts the bridge in the page; the host shares only the types.

/** The terminal that another is opened from, and the directory its shell last reported, as it reported it. */
export type Origin = { id: number; reported?: string };

/** Where a terminal is: the name of its directory, and the repository that is in, with the branch or the commit. */
export type Place = { directory: string; repository: { name: string; branch: string | null } | null };

/** The page numbers its terminals, and names one by its number in each call. */
export interface Host {
  readonly platform: 'win32' | 'darwin' | 'linux';
  /** The full path of the directory this instance is on. */
  readonly directory: string;
  /** The name that its first group gets: that of the repository it is in, else its own. */
  readonly groupName: string;
  /**
   * Starts a terminal's shell, in the directory of the terminal `from`, or else in the instance's. Gives the name of the
   * shell, and rejects when it cannot be started.
   */
  startTerminal(id: number, cols: number, rows: number, from?: Origin): Promise<string>;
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
