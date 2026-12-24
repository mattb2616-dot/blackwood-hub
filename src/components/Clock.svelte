<script lang="ts">
  import { hub } from '../lib/hub.svelte';
  import Time from './Time.svelte';
  /** Off where the time is already in the bar at the top of the page. */
  let { time }: { time: boolean } = $props();
  let now = $state(new Date());
  $effect(() => {
    const t = setInterval(() => (now = new Date()), 10_000);
    return () => clearInterval(t);
  });
</script>

<div class="head">
  {#if time}<Time />{/if}
  <div class="date">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
  <div class="sync">
    {#if hub.status === 'loading'}Updating…
    {:else if hub.status === 'expired'}<button class="rbtn on" onclick={() => hub.connect()}>Reconnect Google</button>
    {:else if hub.status === 'error'}<span class="err">{hub.message}</span>
    {:else if hub.updated}{hub.source.kind === 'sample' ? 'Sample data · ' : ''}Updated {hub.updated.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{/if}
  </div>
</div>

<style>
  .head { display: flex; align-items: center; gap: 8px 20px; flex-wrap: wrap; padding: 0 4px; }
  .date { font-size: 18px; font-weight: 600; }
  .sync { margin-left: auto; font-size: 14px; color: var(--soft); }
  .err { color: #d33; }
</style>
