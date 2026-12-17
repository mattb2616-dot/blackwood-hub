<script lang="ts">
  import { addDays, eventsOnDay, startOfDay } from '../lib/dates';
  import { hub } from '../lib/hub.svelte';
  const today = $derived(startOfDay(hub.updated ?? new Date()));
  const days = $derived([0, 1, 2, 3, 4, 5, 6].map((o) => {
    const day = addDays(today, o);
    return { day, o, list: eventsOnDay(hub.events, day) };
  }));
  const t = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
</script>

<section class="tile">
  <h2>This week <small>Google Calendar</small></h2>
  <div class="days">
    {#each days as d (d.o)}
      <div class="day" class:now={d.o === 0}>
        <b>
          {d.day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}
          <button class="add" aria-label={`Add an event on ${d.day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`} onclick={() => (hub.adding = d.day)}>+</button>
        </b>
        {#each d.list as e (e.id)}
          <span class="chip" style:border-color={hub.person(e.personId).colour}>{e.allDay ? '' : t(e.start) + ' '}{e.title}</span>
        {/each}
      </div>
    {/each}
  </div>
</section>

<style>
  .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; flex: 1; }
  .day { background: var(--bg); border-radius: 12px; padding: 6px; font-size: 12.5px; display: flex; flex-direction: column; gap: 4px; overflow: hidden; }
  .day.now { outline: 2px solid var(--acc); }
  b { font-size: 13px; display: flex; justify-content: space-between; align-items: center; gap: 4px; }
  .add { width: 30px; height: 30px; border-radius: 50%; border: 1px solid var(--line); background: var(--tile); font-size: 18px; line-height: 1; padding: 0; display: grid; place-items: center; flex: none; color: var(--soft); }
  .chip { border-left: 4px solid; padding: 2px 5px; border-radius: 4px; background: var(--tile); line-height: 1.25; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; }
  :global(.phone) .days { grid-template-columns: minmax(0, 1fr); }
  :global(.phone) .day { flex-direction: row; flex-wrap: wrap; align-items: center; padding: 8px 10px; }
  :global(.phone) .day b { width: 100%; }
  :global(.phone) .add { width: 34px; height: 34px; }
</style>
