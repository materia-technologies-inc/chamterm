// The interface's one way to the host. src/host/preload.ts puts the bridge in the page; the host shares only the types.

export interface Host {
  readonly platform: 'win32' | 'darwin' | 'linux';
}

declare global {
  interface Window {
    readonly chamterm: Host;
  }
}
