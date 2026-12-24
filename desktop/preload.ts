/** Läuft vor dem Spiel in dessen Seite: holt den neueren Spielstand und reicht dem Spiel eine schmale Brücke. */
import { contextBridge, ipcRenderer } from 'electron';
import { pullSave } from '../src/web/portal';

interface Facts { save: string | null; steam: boolean; name: string; port: number; run: string; store: boolean }

const facts = ipcRenderer.sendSync('vault:start') as Facts | null;
if (facts) {
  try {
    pullSave(facts.save, localStorage);
  } catch (e) {
    console.error(e);
  }
  const text = (fn: (t: string) => void) => (_: unknown, t: unknown) => fn(String(t));
  contextBridge.exposeInMainWorld('vaultDesktop', {
    steam: facts.steam, name: facts.name, run: facts.run, port: facts.port,
    store: facts.store ? () => ipcRenderer.send('vault:store') : null,
    achieve: (ids: unknown) => ipcRenderer.send('vault:achieve', ids),
    save: (json: unknown) => ipcRenderer.sendSync('vault:save', json),
    friends: () => ipcRenderer.send('vault:friends'),
    probe: (address: unknown) => ipcRenderer.invoke('vault:probe', address),
    setFullscreen: (on: unknown) => ipcRenderer.send('vault:fullscreen', on),
    quit: () => ipcRenderer.send('vault:quit'),
    onNotice: (fn: (t: string) => void) => ipcRenderer.on('vault:notice', text(fn)),
    onClosing: (fn: () => void) => ipcRenderer.on('vault:closing', () => {
      fn();
      ipcRenderer.send('vault:closed');
    }),
  });
}
