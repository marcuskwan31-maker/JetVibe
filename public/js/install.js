// JetVibe as an app: the install button (Windows), the download button (Android), and the copy of
// the game that works without internet (made by sw.js).
const FLAG = 'jetvibe-installed', agent = navigator.userAgent;
const windows = /Windows/.test(agent), android = /Android/.test(agent);
const own = matchMedia('(display-mode: standalone)'); // its own window: this is the installed app
let ask = null, tell = () => {};

const flag = {
  get on() { try { return !!localStorage.getItem(FLAG); } catch (e) { return false; } },
  set on(v) { try { v ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG); } catch (e) { /* private window */ } },
};
// the Android app says so when it opens the page
let inAndroidApp = document.referrer.startsWith('android-app://app.vercel.jetvibe');
try {
  if (inAndroidApp) sessionStorage.setItem(FLAG, '1');
  else inAndroidApp = !!sessionStorage.getItem(FLAG);
} catch (e) { /* private window */ }
export const isApp = () => inAndroidApp || own.matches || navigator.standalone === true;

// never inside the app, and not on the website either once it's installed on this computer
export const canInstall = () => !isApp() && (android || (!flag.on && (windows || !!ask)));
export const installName = windows ? 'Install for Windows' : android ? 'Download for Android' : 'Install the app';
export const installHelp = android ? 'android' : 'onbeforeinstallprompt' in window ? 'menu' : 'none';
export const onInstall = (fn) => (tell = fn);

if (own.matches) flag.on = true;
// (after installing, the browser moves the open page into the app's window)
own.addEventListener('change', () => {
  if (own.matches) flag.on = true;
  tell();
});
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  ask = e;
  flag.on = false; // (the browser only offers it when it isn't installed, or not any more)
  tell();
});
addEventListener('appinstalled', () => {
  ask = null;
  flag.on = true;
  tell();
});
// shows the browser's own question. false: show the help page
export async function install() {
  if (android) {
    const a = document.createElement('a');
    a.href = a.download = 'JetVibe.apk';
    a.click();
    return false;
  }
  if (!ask) return false;
  const q = ask;
  ask = null; // (it can only be used once)
  return q.prompt().then(() => true, () => false);
}
// after the game has loaded: keep a copy of everything on this computer or phone
export async function keepOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    if (isApp()) navigator.storage?.persist?.();
  } catch (e) {
    console.info('No offline copy:', e.message);
  }
}
