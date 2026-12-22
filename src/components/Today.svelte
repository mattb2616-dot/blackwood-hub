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
    <div class="day">
      <h2>
        {d.label}
        <span class="end">
          <small>{d.list.length ? `${d.list.length} event${d.list.length > 1 ? 's' : ''}` : 'Nothing planned'}</small>
          <button class="add" aria-label={`Add an event ${d.label.toLowerCase()}`} onclick={() => (hub.adding = d.day)}>+</button>
        </span>
      </h2>
      {#each d.list as e (e.id)}
        {@const p = hub.person(e.personId)}
        <div class="ev">
          <time>{timeLabel(e, d.day)}</time>
          <i style:background={p.colour}></i>
          <span>{e.title}<em>{p.name}</em></span>
        </div>
      {/each}
    </div>
  {/each}
</section>

<style>
  .ev { display: grid; grid-template-columns: 58px 6px minmax(0, 1fr); gap: 10px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line); }
  time { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 15px; }
  i { width: 6px; height: 30px; border-radius: 3px; }
  span { font-size: 15.5px; }
  em { display: block; font-style: normal; font-size: 13px; color: var(--soft); }
  .end { display: flex; align-items: center; gap: 8px; }
  .add { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: var(--bg); font-size: 22px; line-height: 1; padding: 0; display: grid; place-items: center; flex: none; }
  .day { display: flex; flex-direction: column; gap: 8px; }
  .day + .day { margin-top: 8px; }
  /* On tall screens wider than a phone, such as the fridge, Today and Tomorrow sit side by side. */
  @media (min-width: 600px) {
    :global(main.phone) .tile { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
    :global(main.phone) .day + .day { margin-top: 0; }
  }
</style>
