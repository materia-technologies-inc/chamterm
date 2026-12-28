// The page's only way to the host. The page is sandboxed, so this is built as one CommonJS file.
import { contextBridge } from 'electron';
import type { Host } from '../ui/host.ts';

const bridge: Host = { platform: process.platform as Host['platform'] };
contextBridge.exposeInMainWorld('chamterm', bridge);
