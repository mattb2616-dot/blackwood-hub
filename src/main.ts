import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import './app.css';
import App from './App.svelte';

// Pick up new versions without the family having to close the app: check for an update
// whenever the app comes back on screen and every hour (for the wall screen), and reload
// as soon as a new version has been downloaded.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, 60 * 60 * 1000);
  }
});

export default mount(App, { target: document.getElementById('app')! });
