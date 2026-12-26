<script lang="ts">
  import { addDays, localDate, ymd } from '../lib/dates';
  import { changeText, dayCost, energy, fuelNote, lastWeek, pounds, weekChange, type EnergyDay } from '../lib/energy.svelte';
  import { hub } from '../lib/hub.svelte';

  const days = $derived(energy.data?.days ?? []);
  const week = $derived(lastWeek(days));
  const change = $derived(weekChange(days));
  const hasGas = $derived(week.some((d) => d.gas?.pence != null));
  const most = $derived(Math.max(1, ...week.map((d) => dayCost(d) ?? 0)));
  /** The day tapped on the chart; otherwise the newest. */
  let tapped = $state('');
  const shown = $derived(week.find((d) => d.date === tapped) ?? week[week.length - 1]);

  function name(d: EnergyDay): string {
    if (d.date === ymd(addDays(hub.updated ?? new Date(), -1))) return 'Yesterday';
    return localDate(d.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  }
  const short = (d: EnergyDay) => localDate(d.date).toLocaleDateString('en-GB', { weekday: 'short' });
  const cost = (d: EnergyDay) => {
    const p = dayCost(d);
    return p === null ? 'No readings' : pounds(p);
  };
  function detail(d: EnergyDay): string {
    const part = (label: string, f: EnergyDay['gas']) => (f ? `${label} ${f.pence === null ? '' : `${pounds(f.pence)}, `}${f.kwh.toFixed(1)} kWh` : '');
    return [part('Electricity', d.electricity), part('Gas', d.gas)].filter(Boolean).join(' · ');
  }
  const height = (pence: number | null | undefined) => `${(Math.max(0, pence ?? 0) / most) * 100}%`;
</script>

<section class="tile">
  <h2>Energy <small>Octopus · estimated cost</small></h2>
  {#if shown}
    <div class="top">
      <div>
        <div class="day">{name(shown)}</div>
        <div class="big">{cost(shown)}</div>
      </div>
      {#if hasGas}
        <div class="key"><span><i class="e"></i>Electricity</span><span><i class="g"></i>Gas</span></div>
      {/if}
    </div>
    <p class="preview">{detail(shown)}</p>
    <div class="chart">
      {#each week as d (d.date)}
        <button aria-pressed={d === shown} aria-label={`${name(d)}: ${cost(d)}. ${detail(d)}`} onclick={() => (tapped = d.date)}>
          <span class="bar">
            {#if d.gas?.pence}<span class="g" style:height={height(d.gas.pence)}></span>{/if}
            {#if d.electricity?.pence}<span class="e" style:height={height(d.electricity.pence)}></span>{/if}
          </span>
          <span class="label">{short(d)}</span>
        </button>
      {/each}
    </div>
    {#if change}<p class="change">Last 7 days {pounds(change.now)}. {changeText(change)}</p>
    {:else}<p class="preview">The comparison with last week appears after two full weeks of readings.</p>{/if}
    {#if energy.data && !hasGas}<p class="preview">{fuelNote('gas', energy.data)}</p>{/if}
  {:else if energy.data}
    <p class="preview">{days.some((d) => d.electricity || d.gas) ? 'Octopus doesn’t list prices for your tariff, so there’s no cost to show.' : 'No daily costs yet.'} {fuelNote('electricity', energy.data)} {fuelNote('gas', energy.data)}</p>
  {/if}
</section>

<style>
  .tile { --e: light-dark(#257de0, #338ced); --g: light-dark(#f47230, #e76624); }
  .top { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  .day { font-size: 14px; color: var(--soft); }
  .big { font-size: 36px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; }
  .key { display: flex; gap: 12px; font-size: 13px; color: var(--soft); }
  .key span { white-space: nowrap; }
  .key i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; }
  i.e, .bar .e { background: var(--e); }
  i.g, .bar .g { background: var(--g); }
  .chart { display: flex; }
  .chart button { flex: 1; border: 0; background: none; padding: 6px 0 4px; border-radius: 10px; display: block; }
  .chart button[aria-pressed='true'] { background: var(--bg); }
  .bar { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: 84px; border-bottom: 1px solid var(--line); }
  .bar span { display: block; flex: none; width: 22px; }
  .bar span:first-child { border-radius: 4px 4px 0 0; }
  .bar .g + .e { border-top: 2px solid var(--tile); }
  .label { display: block; text-align: center; font-size: 13px; color: var(--soft); margin-top: 4px; }
  .chart button[aria-pressed='true'] .label { color: var(--ink); font-weight: 700; }
  .change { margin: 0; font-size: 15px; }
</style>
