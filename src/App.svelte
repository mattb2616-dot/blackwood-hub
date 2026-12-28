<script lang="ts">
  import { onMount } from 'svelte';
  import { hub } from './lib/hub.svelte';
  import Clock from './components/Clock.svelte';
  import Time from './components/Time.svelte';
  import Today from './components/Today.svelte';
  import Bins from './components/Bins.svelte';
  import Week from './components/Week.svelte';
  import List from './components/List.svelte';
  import Heating from './components/Heating.svelte';
  import Music from './components/Music.svelte';
  import Photos from './components/Photos.svelte';
  import Voice from './components/Voice.svelte';
  import Settings from './components/Settings.svelte';
  import MyTasks from './components/MyTasks.svelte';
  import Runs from './components/Runs.svelte';
  import Energy from './components/Energy.svelte';
  import { energy } from './lib/energy.svelte';
  import Weather from './components/Weather.svelte';
  import { weather } from './lib/weather.svelte';
  import GameTile from './components/GameTile.svelte';
  import AddEvent from './components/AddEvent.svelte';
  import { todoist } from './lib/todoist.svelte';

  let width = $state(window.innerWidth);
  let height = $state(window.innerHeight);
  let settingsOpen = $state(false);
  const wall = $derived(hub.settings.view === 'wall' || (hub.settings.view === 'auto' && width >= 1100 && width > height));

  // One column. My tasks goes below Shopping here, so that it doesn't push Shopping down; elsewhere it sits under To-dos.
  const narrow = $derived(!wall && width < 600);

  /** The children's Christmas games are offered 18 to 26 December. */
  const gameSeason = $derived.by(() => {
    const d = hub.updated ?? new Date();
    return d.getMonth() === 11 && d.getDate() >= 18 && d.getDate() <= 26;
  });

  const AREAS: Record<string, string> = {
    planner: '"head head head head" "today week week shop" "today week week jobs" "heat music photo jobs"',
    kitchen: '"head head head head" "today shop jobs photo" "today shop jobs photo" "heat music week week"',
    calm: '"head head head head" "photo photo photo today" "photo photo photo shop" "heat music week jobs"'
  };

  onMount(() => {
    hub.start().then(() => energy.start());
    weather.start();
  });
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#if !wall}
  <header>
    <Time />
    <h1>Blackwood Hub</h1>
    <button class="menu" onclick={() => (settingsOpen = true)} aria-label="Settings">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z" /></svg>
    </button>
  </header>
{/if}

<main class:wall class:phone={!wall} style:grid-template-areas={wall ? AREAS[hub.settings.layout] : null}>
  <div style:grid-area={wall ? "head" : null} class="headwrap">
    <Clock time={wall} />
    <Weather onsetup={() => (settingsOpen = true)} />
    {#if wall}{#if gameSeason}<GameTile game="christmas" compact />{/if}<GameTile game="poo" compact />{/if}
    {#if wall}<Voice inline /><button class="gear" onclick={() => (settingsOpen = true)} aria-label="Settings">⚙</button>{/if}
  </div>
  {#if !wall}{#if gameSeason}<div class="half"><GameTile game="christmas" /></div>{/if}<div class:half={gameSeason}><GameTile game="poo" /></div>{/if}
  <div style:grid-area={wall ? "today" : null} class="stack"><Today /><Bins /></div>
  <div style:grid-area={wall ? "jobs" : null} class="stack half"><List kind="jobs" />{#if todoist.on && !narrow}<MyTasks />{/if}</div>
  <div style:grid-area={wall ? "shop" : null} class="half"><List kind="shop" /></div>
  {#if todoist.on && narrow}<div><MyTasks /></div>{/if}
  <div style:grid-area={wall ? "week" : null} class="stack"><Week />{#if hub.runs.length}<Runs />{/if}{#if energy.data && !wall}<Energy />{/if}</div>
  <div style:grid-area={wall ? "heat" : null}>{#if energy.data && wall}<Energy />{:else}<Heating />{/if}</div>
  <div style:grid-area={wall ? "music" : null}><Music /></div>
  <div style:grid-area={wall ? "photo" : null}><Photos /></div>
</main>

{#if hub.source.kind === 'sample' && !wall}
  <p class="sample">Showing sample data. {#if hub.canConnect}<button onclick={() => hub.connect()}>Connect Google</button>{/if}</p>
{/if}

{#if !wall}<Voice />{/if}
<Settings bind:open={settingsOpen} />
<AddEvent />

<style>
  header { background: var(--acc); color: #fff; display: flex; align-items: center; gap: 14px; padding: max(8px, env(safe-area-inset-top)) 16px 8px; position: sticky; top: 0; z-index: 5; }
  h1 { flex: 1; margin: 0; font-size: 18px; line-height: 1.15; font-weight: 800; letter-spacing: -0.02em; }
  .menu { flex: none; margin: 0 -8px 0 auto; border: 0; background: none; color: #fff; width: 44px; height: 44px; display: grid; place-items: center; }
  @media (max-width: 349px) { h1 { display: none; } }
  main { display: grid; gap: 12px; }
  main > div { display: flex; flex-direction: column; min-height: 0; }
  main > div > :global(.tile) { flex: 1; }
  main.phone { grid-template-columns: minmax(0, 1fr); max-width: 560px; margin: 0 auto; padding: 14px 14px 110px; }
  main.phone > .headwrap > :global(.head) { flex: 1 0 100%; }
  /* Tall screens wider than a phone, such as the fridge: fill the width, with To-dos (left) and Shopping side by side. */
  @media (min-width: 600px) {
    header { gap: 20px; }
    h1 { font-size: 28px; }
    main.phone { max-width: none; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    main.phone > div { grid-column: 1 / -1; }
    main.phone > .half { grid-column: auto; }
    main.phone .stack > :global(.tile:last-child) { flex: 1 0 auto; }
  }
  main.wall { height: 100dvh; padding: 14px; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: minmax(82px, auto) repeat(3, minmax(0, 1fr)); }
  .stack { gap: 12px; }
  main.phone .stack > :global(.tile) { flex: none; }
  main.wall .stack > :global(.tile) { min-height: 0; flex-basis: 0; }
  main.wall .stack > :global(.tile.bins) { flex: none; }
  .headwrap { flex-direction: row !important; align-items: center; gap: 8px 20px; flex-wrap: wrap; }
  .headwrap > :global(.head) { flex: 1 0 300px; }
  .gear { border: 0; background: none; color: var(--soft); font-size: 26px; width: 48px; height: 48px; }
  .sample { text-align: center; color: var(--soft); font-size: 14px; margin: -96px 0 110px; }
  .sample button { border: 0; background: none; color: var(--acc); font-weight: 700; text-decoration: underline; }
</style>
