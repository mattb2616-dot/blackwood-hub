<script lang="ts">
  import { weather, ymd } from '../lib/weather.svelte';
  import { addDays } from '../lib/dates';

  let { onsetup }: { onsetup: () => void } = $props();

  let now = $state(new Date());
  $effect(() => {
    const t = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(t);
  });

  // Label by date, so a forecast fetched before midnight doesn't call tomorrow "Today".
  const days = $derived.by(() => {
    const today = ymd(now);
    const tomorrow = ymd(addDays(now, 1));
    return (weather.forecast?.days ?? [])
      .filter((d) => d.date === today || d.date === tomorrow)
      .map((d) => ({ ...d, label: d.date === today ? 'Today' : 'Tomorrow' }));
  });
</script>

{#if !weather.place}
  <button class="setup" onclick={onsetup}>☀️ Add your postcode for the weather</button>
{:else if days.length}
  <div class="wx" title={`${weather.forecast?.source} forecast for ${weather.place.name}`}>
    {#each days as d (d.date)}
      <div class="day">
        <span class="icon" aria-hidden="true">{d.icon}</span>
        <div>
          <div class="top"><b>{d.label}</b> <span class="temps">{d.high}°<span class="low">&nbsp;/ {d.low}°</span></span></div>
          <div class="more">{d.text} · {d.rain}% rain · {d.wind} mph</div>
        </div>
      </div>
    {/each}
  </div>
{:else if weather.error}
  <div class="more">Weather: {weather.error}</div>
{/if}

<style>
  .wx { display: flex; gap: 8px 20px; flex-wrap: wrap; }
  .day { display: flex; align-items: center; gap: 8px; }
  .icon { font-size: 30px; line-height: 1; }
  .top { font-size: 16px; line-height: 1.2; }
  .temps { font-weight: 800; font-variant-numeric: tabular-nums; }
  .low { color: var(--soft); font-weight: 600; }
  .more { font-size: 13px; color: var(--soft); line-height: 1.3; }
  .setup { border: 0; background: none; color: var(--soft); font-size: 14px; padding: 8px 0; text-decoration: underline; }
</style>
