// The interface's one way to the host. src/host/preload.ts puts the bridge in the page; the host shares only the types.

/** The page numbers its terminals, and names one by its number in each call. */
export interface Host {
  readonly platform: 'win32' | 'darwin' | 'linux';
  /** Starts a terminal's shell; the end of the last one closes the window. Rejects when it cannot be started. */
  startTerminal(id: number, cols: number, rows: number): Promise<void>;
  writeTerminal(id: number, data: string | Uint8Array): void;
  resizeTerminal(id: number, cols: number, rows: number): void;
  /** Hears a shell's output, as UTF-8 bytes that can end inside a character. */
  onTerminalOutput(id: number, listener: (bytes: Uint8Array) => void): void;
  /** Says how many bytes of output the terminal has processed, which lets the shell go on when it waits. */
  terminalOutputTaken(id: number, bytes: number): void;
  /** Opens an http or https link in the default browser, and rejects any other. */
  openLink(url: string): Promise<void>;
}

declare global {
  interface Window {
    readonly chamterm: Host;
  }
}
