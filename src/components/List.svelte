<script lang="ts">
  import { hub } from '../lib/hub.svelte';
  import type { ListItem, ListKind } from '../lib/types';
  let { kind }: { kind: ListKind } = $props();
  let text = $state('');
  const items = $derived([...hub.lists[kind]].sort((a, b) => Number(a.done) - Number(b.done)));
  const left = $derived(items.filter((x) => !x.done).length);
  const title = $derived(kind === 'shop' ? 'Shopping' : 'To-dos');
  let editing = $state<string | null>(null);
  let draft = $state('');
  function startEdit(item: ListItem) {
    editing = item.id;
    draft = item.title;
  }
  function finishEdit(item: ListItem) {
    if (editing !== item.id) return;
    editing = null;
    hub.rename(kind, item, draft);
  }
  function editKey(e: KeyboardEvent, item: ListItem) {
    if (e.key === 'Enter') finishEdit(item);
    if (e.key === 'Escape') editing = null;
  }
  function focus(el: HTMLInputElement) {
    el.focus();
    el.select();
  }
  function submit(e: SubmitEvent) {
    e.preventDefault();
    hub.add(kind, text);
    text = '';
  }
</script>

<section class="tile">
  <h2>{title} <small>{left} {kind === 'shop' ? 'to get' : 'left'}</small></h2>
  <ul>
    {#each items as item (item.id)}
      <li class:done={item.done}>
        <button class="tick" aria-label={`${item.done ? 'Untick' : 'Tick'} ${item.title}`} onclick={() => hub.toggle(kind, item)}>{item.done ? '✓' : ''}</button>
        {#if editing === item.id}
          <input
            class="edit"
            bind:value={draft}
            use:focus
            onblur={() => finishEdit(item)}
            onkeydown={(e) => editKey(e, item)}
            aria-label={`Edit ${item.title}`}
            enterkeyhint="done"
          />
        {:else}
          <button class="label" aria-label={`Edit ${item.title}`} onclick={() => startEdit(item)}>{item.title}</button>
        {/if}
        <button class="x" aria-label={`Remove ${item.title}`} onclick={() => hub.remove(kind, item)}>×</button>
      </li>
    {/each}
  </ul>
  {#if items.length > left}
    <button class="clear" onclick={() => hub.clearDone(kind)}>Clear ticked</button>
  {/if}
  <form onsubmit={submit}>
    <input bind:value={text} placeholder={kind === 'shop' ? 'Add an item' : 'Add a to-do'} aria-label={`Add to ${title}`} enterkeyhint="done" />
    <button>Add</button>
  </form>
</section>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  .tick { width: 32px; height: 32px; flex: none; border-radius: 50%; border: 2px solid var(--soft); background: none; display: grid; place-items: center; padding: 0; }
  li.done .tick { background: var(--acc); border-color: var(--acc); color: #fff; }
  li.done .label { text-decoration: line-through; color: var(--soft); }
  .label { flex: 1; font-size: 16px; text-align: left; border: 0; background: none; padding: 6px 0; color: inherit; font-family: inherit; cursor: text; min-height: 36px; }
  .edit { flex: 1; min-width: 0; font-size: 16px; padding: 6px 10px; border-radius: 10px; border: 1px solid var(--acc); background: var(--bg); min-height: 36px; }
  .x { border: 0; background: none; color: var(--soft); font-size: 22px; width: 36px; height: 36px; flex: none; }
  .clear { align-self: flex-start; border: 0; background: none; color: var(--soft); text-decoration: underline; padding: 4px 0; font-size: 14px; }
  form { display: flex; gap: 6px; margin-top: auto; }
  input { flex: 1; font-size: 16px; padding: 9px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--bg); min-height: 44px; }
  form button { border: 0; border-radius: 12px; background: var(--ink); color: var(--bg); padding: 0 16px; font-weight: 700; min-height: 44px; }
</style>
