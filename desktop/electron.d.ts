/** Nur was `desktop/` von Electron benutzt. Electron selbst kommt fertig gebaut ins Paket, nicht über npm. */
declare module 'electron' {
  interface Event { preventDefault(): void }
  interface IpcEvent { returnValue: unknown; senderFrame: { url: string } | null }
  interface WebContents {
    send(channel: string, ...args: unknown[]): void;
    getURL(): string;
    setWindowOpenHandler(fn: (d: { url: string }) => { action: 'deny' }): void;
    on(event: 'will-navigate', fn: (e: Event, url: string) => void): void;
    on(event: 'render-process-gone', fn: (e: Event, d: { reason: string }) => void): void;
    on(event: 'did-finish-load' | 'did-navigate', fn: () => void): void;
    on(event: 'before-input-event', fn: (e: Event, i: { type: string; key: string; code: string; alt: boolean; control: boolean; isAutoRepeat: boolean }) => void): void;
    session: { flushStorageData(): void; setPermissionRequestHandler(fn: (w: unknown, permission: string, done: (ok: boolean) => void) => void): void; setPermissionCheckHandler(fn: (w: unknown, permission: string) => boolean): void };
  }
  export class BrowserWindow {
    constructor(o: Record<string, unknown>);
    webContents: WebContents;
    loadURL(url: string): Promise<void>;
    show(): void;
    showInactive(): void;
    focus(): void;
    restore(): void;
    destroy(): void;
    isMinimized(): boolean;
    isDestroyed(): boolean;
    isFullScreen(): boolean;
    setFullScreen(on: boolean): void;
    maximize(): void;
    once(event: 'ready-to-show', fn: () => void): void;
    on(event: 'close', fn: (e: Event) => void): void;
  }
  export const app: {
    commandLine: { appendSwitch(name: string, value?: string): void };
    requestSingleInstanceLock(): boolean;
    on(event: 'second-instance', fn: (e: Event, argv: string[]) => void): void;
    on(event: 'window-all-closed' | 'will-quit', fn: () => void): void;
    whenReady(): Promise<void>;
    quit(): void;
    exit(code?: number): void;
    getLocale(): string;
    getPath(name: 'userData' | 'appData'): string;
    setPath(name: 'userData', path: string): void;
    setAppUserModelId(id: string): void;
    isPackaged: boolean;
  };
  export const protocol: {
    registerSchemesAsPrivileged(s: { scheme: string; privileges: Record<string, boolean> }[]): void;
    handle(scheme: string, fn: (r: Request) => Response | Promise<Response>): void;
  };
  export const ipcMain: { on(channel: string, fn: (e: IpcEvent, ...args: unknown[]) => void): void; handle(channel: string, fn: (e: IpcEvent, ...args: unknown[]) => unknown): void };
  export const ipcRenderer: { sendSync(channel: string, ...args: unknown[]): unknown; send(channel: string, ...args: unknown[]): void; invoke(channel: string, ...args: unknown[]): Promise<unknown>; on(channel: string, fn: (e: unknown, ...args: unknown[]) => void): void };
  export const contextBridge: { exposeInMainWorld(name: string, api: unknown): void };
  export const dialog: { showErrorBox(title: string, text: string): void };
  export const Menu: { setApplicationMenu(m: null): void };
  export const shell: { openExternal(url: string): Promise<void> };
  export const powerSaveBlocker: { start(kind: 'prevent-display-sleep'): number };
}
