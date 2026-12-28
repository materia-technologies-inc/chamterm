// The interface's one way to the host. src/host/preload.ts puts the bridge in the page; the host shares only the types.

export interface Host {
  readonly platform: 'win32' | 'darwin' | 'linux';
  /** Starts the window's shell; its end closes the window. Rejects when it cannot be started. */
  startTerminal(cols: number, rows: number): Promise<void>;
  writeTerminal(data: string | Uint8Array): void;
  resizeTerminal(cols: number, rows: number): void;
  /** Hears the shell's output, as UTF-8 bytes that can end inside a character. */
  onTerminalOutput(listener: (bytes: Uint8Array) => void): void;
  /** Says how many bytes of output the terminal has processed, which lets the shell go on when it waits. */
  terminalOutputTaken(bytes: number): void;
  /** Opens an http or https link in the default browser, and rejects any other. */
  openLink(url: string): Promise<void>;
}

declare global {
  interface Window {
    readonly chamterm: Host;
  }
}
