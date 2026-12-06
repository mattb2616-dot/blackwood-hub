<script lang="ts">
  import { byDue, dueLabel, todoist } from '../lib/todoist.svelte';
  let text = $state('');
  const items = $derived([...todoist.tasks].sort(byDue));
  const left = $derived(items.filter((x) => !x.done).length);
  $effect(() => {
    todoist.start();
  });
  function submit(e: SubmitEvent) {
    e.preventDefault();
    todoist.add(text);
    text = '';
  }
</script>

<section class="tile">
  <h2>My tasks <small>{left} to do · Todoist</small></h2>
  {#if todoist.error}<p class="err">{todoist.error}</p>{/if}
  <ul>
    {#each items as t (t.id)}
      {@const due = dueLabel(t.due)}
      <li class:done={t.done}>
        <button class="tick" aria-label={`${t.done ? 'Untick' : 'Tick'} ${t.content}`} onclick={() => todoist.toggle(t)}>{t.done ? '✓' : ''}</button>
        <span>{t.content}</span>
        {#if due}<em class:late={due === 'Overdue'}>{due}</em>{/if}
      </li>
    {:else}
      <li class="none">Nothing due. Nice.</li>
    {/each}
  </ul>
  <form onsubmit={submit}>
    <input bind:value={text} placeholder="Add a task for today" aria-label="Add to My tasks" enterkeyhint="done" />
    <button>Add</button>
  </form>
</section>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  li.none { color: var(--soft); font-size: 15px; }
  .tick { width: 32px; height: 32px; flex: none; border-radius: 50%; border: 2px solid var(--soft); background: none; display: grid; place-items: center; padding: 0; }
  li.done .tick { background: var(--acc); border-color: var(--acc); color: #fff; }
  li.done span { text-decoration: line-through; color: var(--soft); }
  span { flex: 1; font-size: 16px; }
  em { font-style: normal; font-size: 13px; color: var(--soft); flex: none; }
  em.late { color: var(--acc); font-weight: 700; }
  .err { color: var(--acc); font-size: 14px; margin: 0; }
  form { display: flex; gap: 6px; margin-top: auto; }
  input { flex: 1; font-size: 16px; padding: 9px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--bg); min-height: 44px; }
  form button { border: 0; border-radius: 12px; background: var(--ink); color: var(--bg); padding: 0 16px; font-weight: 700; min-height: 44px; }
</style>
