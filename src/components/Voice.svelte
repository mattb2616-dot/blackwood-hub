<script lang="ts">
  import { hub } from '../lib/hub.svelte';
  import { dinner } from '../lib/dinner.svelte';
  import { parseVoice } from '../lib/voice';
  let { inline = false }: { inline?: boolean } = $props();

  type Rec = { lang: string; interimResults: boolean; start(): void; stop(): void; onresult: (e: any) => void; onend: () => void; onerror: (e: any) => void };
  const Ctor: (new () => Rec) | undefined = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  let listening = $state(false);
  let heard = $state('');
  let rec: Rec | null = null;

  function toggle() {
    if (!Ctor) return;
    if (listening) return rec?.stop();
    rec = new Ctor();
    rec.lang = 'en-GB';
    rec.interimResults = true;
    rec.onresult = (e) => {
      const r = e.results[e.results.length - 1];
      heard = r[0].transcript;
      if (r.isFinal) {
        const oven = dinner.voice(heard);
        const cmd = oven ? null : parseVoice(heard);
        if (oven) heard = oven;
        else if (cmd) {
          hub.add(cmd.list, cmd.title);
          heard = `Added “${cmd.title}” to ${cmd.list === 'shop' ? 'Shopping' : 'To-dos'}`;
        } else heard = 'Try “add milk to the shopping list”';
      }
    };
    rec.onerror = (e) => (heard = e.error === 'not-allowed' ? 'Microphone not allowed' : 'Didn’t catch that');
    rec.onend = () => (listening = false);
    heard = 'Listening…';
    listening = true;
    rec.start();
  }
</script>

{#if Ctor}
  <div class="voice" class:inline>
    {#if heard}<span aria-live="polite">{heard}</span>{/if}
    <button class:on={listening} onclick={toggle} aria-label={listening ? 'Stop listening' : 'Add by voice'}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2Z" /></svg>
    </button>
  </div>
{/if}

<style>
  .voice { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); display: flex; align-items: center; gap: 10px; z-index: 10; }
  .voice.inline { position: static; flex-direction: row; }
  .voice.inline button { width: 52px; height: 52px; box-shadow: none; }
  span { background: var(--ink); color: var(--bg); padding: 8px 12px; border-radius: 12px; font-size: 14px; max-width: 60vw; }
  button { width: 60px; height: 60px; border-radius: 50%; border: 0; background: var(--acc); color: #fff; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25); display: grid; place-items: center; }
  button.on { background: var(--ink); color: var(--bg); }
</style>
