<script lang="ts">
  import { dinner } from '../lib/dinner.svelte';
  import DishPic from './DishPic.svelte';
  import { dishPic, isOven, stepButton, stepDetail, stepVerb } from '../lib/dinner';
  let dlg: HTMLDialogElement;
  const showing = $derived(dinner.due.length > 0);
  $effect(() => {
    // Reopen each time so that it's on top of anything else that's open, such as Settings.
    if (showing && !dlg.open) dlg.showModal();
    if (!showing && dlg.open) dlg.close();
  });
</script>

<dialog bind:this={dlg} oncancel={(e) => e.preventDefault()} onclose={() => dinner.due.length && dinner.snooze()} aria-label="Oven timer">
  {#each dinner.due as s (s.key)}
    <div class="step" role="alert">
      <div class="pic"><DishPic pic={dishPic(s.dish.name)} size={dinner.due.length > 1 ? 96 : 150} /></div>
      <p class="what">{stepVerb(s)}</p>
      <p class="name">{s.dish.name}</p>
      {#if s.kind === 'in' && s.dish.where !== 'Hob'}
        <p class="temp">{s.dish.temp}°C</p>
        {#if isOven(s.dish)}<p class="more"><b>or {s.dish.temp - 20}°C in a fan oven</b></p>{/if}
      {/if}
      <p class="more">{stepDetail(s)}</p>
      {#if s.kind === 'in' && s.clash.length}
        <p class="more">Shares {s.dish.where.toLowerCase()} with {s.clash.map((d) => `${d.name} (${d.temp}°C)`).join(', ')}.</p>
      {/if}
      <button class="done" onclick={() => dinner.mark(s)}>{stepButton(s)}</button>
    </div>
  {/each}
  <button class="later" onclick={() => dinner.snooze()}>Remind me in 5 minutes</button>
</dialog>

<style>
  dialog { border: 0; border-radius: 22px; padding: 22px; width: min(560px, 94vw); max-height: 92dvh; overflow: auto; background: var(--acc-deep); color: #fff; text-align: center; }
  dialog::backdrop { background: rgba(0, 0, 0, 0.7); }
  p { margin: 0; }
  .pic { display: flex; justify-content: center; }
  .pic > :global(svg) { padding: 8px; border-radius: 50%; background: #fdf3e3; }
  .step { padding-bottom: 18px; margin-bottom: 18px; border-bottom: 1px solid rgba(255, 255, 255, 0.35); }
  .what { font-size: 22px; font-weight: 700; }
  .name { font-size: 38px; font-weight: 800; line-height: 1.1; letter-spacing: -0.02em; }
  .temp { font-size: 72px; font-weight: 800; line-height: 1.15; }
  .more { font-size: 18px; margin-top: 4px; }
  .done { display: block; width: 100%; margin-top: 16px; border: 0; border-radius: 16px; background: #fff; color: #15171c; font-size: 24px; font-weight: 800; min-height: 68px; }
  .later { border: 0; background: none; color: #fff; font-size: 17px; font-weight: 600; text-decoration: underline; min-height: 44px; }
  :focus-visible { outline-color: #fff; }
</style>
