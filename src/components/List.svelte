<script lang="ts">
  import { hub } from '../lib/hub.svelte';
  import type { ListKind } from '../lib/types';
  let { kind }: { kind: ListKind } = $props();
  let text = $state('');
  const items = $derived([...hub.lists[kind]].sort((a, b) => Number(a.done) - Number(b.done)));
  const left = $derived(items.filter((x) => !x.done).length);
  const title = $derived(kind === 'shop' ? 'Shopping' : 'Jobs');
  function submit(e: SubmitEvent) {
    e.preventDefault();
    hub.add(kind, text);
    text = '';
  }
</script>

<section class="tile">
  <h2>{title} <small>{left} {kind === 'shop' ? 'to get' : 'to do'}</small></h2>
  <ul>
    {#each items as item (item.id)}
      <li class:done={item.done}>
        <button class="tick" aria-label={`${item.done ? 'Untick' : 'Tick'} ${item.title}`} onclick={() => hub.toggle(kind, item)}>{item.done ? '✓' : ''}</button>
        <span>{item.title}</span>
        <button class="x" aria-label={`Remove ${item.title}`} onclick={() => hub.remove(kind, item)}>×</button>
      </li>
    {/each}
  </ul>
  {#if items.length > left}
    <button class="clear" onclick={() => hub.clearDone(kind)}>Clear ticked</button>
  {/if}
  <form onsubmit={submit}>
    <input bind:value={text} placeholder={kind === 'shop' ? 'Add an item' : 'Add a job'} aria-label={`Add to ${title}`} enterkeyhint="done" />
    <button>Add</button>
  </form>
</section>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  .tick { width: 32px; height: 32px; flex: none; border-radius: 50%; border: 2px solid var(--soft); background: none; display: grid; place-items: center; padding: 0; }
  li.done .tick { background: var(--acc); border-color: var(--acc); color: #fff; }
  li.done span { text-decoration: line-through; color: var(--soft); }
  span { flex: 1; font-size: 16px; }
  .x { border: 0; background: none; color: var(--soft); font-size: 22px; width: 36px; height: 36px; flex: none; }
  .clear { align-self: flex-start; border: 0; background: none; color: var(--soft); text-decoration: underline; padding: 4px 0; font-size: 14px; }
  form { display: flex; gap: 6px; margin-top: auto; }
  input { flex: 1; font-size: 16px; padding: 9px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--bg); min-height: 44px; }
  form button { border: 0; border-radius: 12px; background: var(--ink); color: var(--bg); padding: 0 16px; font-weight: 700; min-height: 44px; }
</style>
