<script lang="ts">
  import { addDays, localDate, ymd } from '../lib/dates';
  import { DAYS, weekFor } from '../lib/runs';
  import { hub } from '../lib/hub.svelte';
  const now = $derived(hub.updated ?? new Date());
  const today = $derived(ymd(now));
  const week = $derived(weekFor(hub.runs, now));
  const days = $derived(week ? week.days.map((d) => ({ ...d, date: ymd(addDays(localDate(week.start), d.day)) })) : []);
  /** Days tapped open or shut. Without a tap, only today shows in full. */
  let tapped = $state<Record<string, boolean>>({});
</script>

<section class="tile">
  <h2>Matt’s runs this week <small>{week ? [week.label, week.target].filter(Boolean).join(' · ') : ''}</small></h2>
  {#if week}
    <ul>
      {#each days as d (d.date)}
        {@const full = tapped[d.date] ?? d.date === today}
        <li class:now={d.date === today} class:past={d.date < today}>
          <button aria-expanded={full} onclick={() => (tapped[d.date] = !full)}>
            <b>{DAYS[d.day]}</b>
            <span class="text"><em>{d.kind}</em><span class:short={!full}>{d.text}</span></span>
          </button>
        </li>
      {/each}
    </ul>
    {#if week.note}<p class="preview">{week.note}</p>{/if}
  {:else}
    <p class="preview">No runs planned this week.</p>
  {/if}
</section>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  li.past { opacity: 0.6; }
  li.now { background: var(--bg); border-radius: 12px; outline: 2px solid var(--acc); outline-offset: -2px; }
  button { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 10px; width: 100%; min-height: 44px; padding: 8px 10px; border: 0; background: none; text-align: left; }
  b { font-size: 15px; }
  em { display: block; font-style: normal; font-size: 13px; font-weight: 700; color: var(--soft); }
  .text { font-size: 15.5px; line-height: 1.35; }
  .short { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
</style>
