<script lang="ts">
  import { dinner } from '../lib/dinner.svelte';
  import DishPic from './DishPic.svelte';
  import { dishPic, countdown, stepTitle } from '../lib/dinner';
  let { compact = false }: { compact?: boolean } = $props();
  const text = $derived.by(() => {
    const s = dinner.next;
    if (!dinner.plan.started) return 'Oven timer';
    if (!s) return 'Everything’s done';
    const left = s.at - dinner.now;
    return `${left > 0 ? countdown(left) : 'Now'}: ${stepTitle(s)}`;
  });
</script>

<a href="#dinner" class:compact><DishPic pic={dinner.plan.started && dinner.next ? dishPic(dinner.next.dish.name) : 'pudding'} size={compact ? 40 : 48} /><span class="words"><b>Christmas dinner</b><span>{text}</span></span></a>

<style>
  a { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 16px; border-radius: 18px; background: var(--acc-deep); color: #fff; text-decoration: none; }
  b { font-size: 18px; }
  .words { display: flex; flex-direction: column; line-height: 1.25; }
  .words span { font-variant-numeric: tabular-nums; font-size: 16px; font-weight: 600; }
  a.compact { min-height: 48px; padding: 6px 14px 6px 10px; }
  .compact b { font-size: 14px; }
</style>
