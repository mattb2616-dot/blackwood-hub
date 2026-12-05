<script lang="ts">
  import { addDays, eventsOnDay, startOfDay, timeLabel } from '../lib/dates';
  import { hub } from '../lib/hub.svelte';
  const today = $derived(startOfDay(hub.updated ?? new Date()));
  const days = $derived([0, 1].map((o) => {
    const day = addDays(today, o);
    return { day, label: o ? 'Tomorrow' : 'Today', list: eventsOnDay(hub.events, day) };
  }));
</script>

<section class="tile">
  {#each days as d}
    <h2>{d.label} <small>{d.list.length ? `${d.list.length} event${d.list.length > 1 ? 's' : ''}` : 'Nothing planned'}</small></h2>
    {#each d.list as e (e.id)}
      {@const p = hub.person(e.personId)}
      <div class="ev">
        <time>{timeLabel(e, d.day)}</time>
        <i style:background={p.colour}></i>
        <span>{e.title}<em>{p.name}</em></span>
      </div>
    {/each}
  {/each}
</section>

<style>
  .ev { display: grid; grid-template-columns: 58px 6px minmax(0, 1fr); gap: 10px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line); }
  time { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 15px; }
  i { width: 6px; height: 30px; border-radius: 3px; }
  span { font-size: 15.5px; }
  em { display: block; font-style: normal; font-size: 13px; color: var(--soft); }
  h2 + h2, .ev + h2 { margin-top: 8px; }
</style>
