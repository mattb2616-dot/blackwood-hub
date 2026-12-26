<script lang="ts">
  import { DAY_MS, dayLabel, startOfDay } from '../lib/dates';
  import { binDays, binNames, type BinColour } from '../lib/bins';
  import { hub } from '../lib/hub.svelte';

  const now = $derived(hub.updated ?? new Date());
  const days = $derived(binDays(hub.events, now));
  const next = $derived(days[0]);
  const away = $derived(next ? Math.round((next.day.getTime() - startOfDay(now).getTime()) / DAY_MS) : 0);
  const COLOURS: Record<BinColour, string> = { grey: '#7b8188', blue: '#2a61b8', green: '#2f8f4e', brown: '#8a5a34' };

  const date = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
</script>

{#snippet icon(c: BinColour)}
  <svg viewBox="0 0 70 90" aria-hidden="true">
    <path d="M10 22h50l-6 62H16z" fill={COLOURS[c]} /><path d="M5 12q30-10 60 0v10H5z" fill={COLOURS[c]} />
    <path d="M5 18h60v5H5z" fill="#000" opacity="0.25" /><circle cx="19" cy="83" r="7" fill="#15191c" /><circle cx="19" cy="83" r="3" fill="#8a949a" />
  </svg>
{/snippet}

{#if next}
  <section class="tile bins" class:soon={away <= 1}>
    <h2>Bins {#if away === 1}<small class="out">Put out tonight</small>{/if}</h2>
    <div class="cols">
      <div class="next">
        <span class="icons">{#each next.bins as c}{@render icon(c)}{/each}</span>
        <div>
          <b>{binNames(next.bins)}</b>
          <span class="when">{away <= 1 ? `${dayLabel(next.day, now)}, ` : ''}{date(next.day)}{away > 1 ? `, in ${away} days` : ''}</span>
        </div>
      </div>
      {#if days.length > 1}
        <ul>
          {#each days.slice(1, 4) as d (d.day.getTime())}
            <li><span class="icons">{#each d.bins as c}{@render icon(c)}{/each}</span><span class="name">{binNames(d.bins)}</span><time>{date(d.day)}</time></li>
          {/each}
        </ul>
      {/if}
    </div>
  </section>
{/if}

<style>
  .soon { outline: 2px solid var(--acc); outline-offset: -2px; }
  .tile h2 .out { background: var(--acc); color: #fff; font-weight: 700; border-radius: 10px; padding: 2px 10px; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .next { display: flex; align-items: center; }
  .icons { flex: none; display: flex; margin-right: 12px; }
  svg { display: block; height: 58px; width: 45px; }
  b { display: block; font-size: 20px; line-height: 1.2; }
  .when { font-size: 15.5px; color: var(--soft); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; padding: 5px 0; border-top: 1px solid var(--line); font-size: 15px; }
  li svg { height: 24px; width: 19px; }
  .name { flex: 1; }
  time { color: var(--soft); white-space: nowrap; }
  /* Tall screens wider than a phone, such as the fridge: the next bin on the left, the later ones on the right. */
  @media (min-width: 600px) {
    :global(main.phone) .cols { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; align-items: center; }
    :global(main.phone) svg { height: 76px; width: 59px; }
    :global(main.phone) li svg { height: 24px; width: 19px; }
    :global(main.phone) b { font-size: 24px; }
    :global(main.phone) li:first-child { border-top: 0; }
  }
  /* The wall layouts fill the screen exactly, so there it shows the next collection only. */
  :global(main.wall) ul { display: none; }
</style>
