// JetVibe as an app: the install button, and the copy of the game that works without internet
// (made by sw.js).
let ask = null, done = false, saved = false, tell = () => {};
export const isApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const windows = /Windows/.test(navigator.userAgent);

// on Windows the button is always there; elsewhere only when the browser can install
export const canInstall = () => !isApp && (windows || !!ask || done);
export const installName = windows ? 'Install for Windows' : 'Install the app';
export function installNote() {
  if (!done) return 'Play without internet';
  return saved ? `Installed. ${windows ? "It's in your Start menu" : 'Ready to play offline'}` : 'Installed. Saving the game, keep this open';
}
export const onInstall = (fn) => (tell = fn);

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  ask = e;
  tell();
});
addEventListener('appinstalled', () => {
  ask = null;
  done = true;
  tell();
});
// shows the browser's own question. false: this browser has none (or the app is there already)
export async function install() {
  if (done) return true;
  if (!ask) return false;
  const q = ask;
  ask = null; // (it can only be used once)
  return q.prompt().then(() => true, () => false);
}
// after the game has loaded: keep a copy of everything on this computer
export async function keepOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    saved = true;
    tell();
    if (isApp) navigator.storage?.persist?.();
  } catch (e) {
    console.info('No offline copy:', e.message);
  }
}
