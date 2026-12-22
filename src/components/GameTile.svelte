<script lang="ts">
  // The children's Christmas game: a page of its own (public/games/christmas) that opens in place of the app.
  let { compact = false }: { compact?: boolean } = $props();
</script>

<a href="games/christmas/?hub" class:compact>
  <svg viewBox="0 0 60 60" width={compact ? 40 : 48} height={compact ? 40 : 48} aria-hidden="true"><path fill="#7a4a24" d="M26 46h8v10h-8z" /><path fill="#2fb380" d="M30 6l14 18h-6l11 14h-6l9 11H8l9-11h-6l11-14h-6z" /><g fill="#ffd45e"><circle cx="30" cy="7" r="5" /><circle cx="24" cy="32" r="3" /><circle cx="38" cy="42" r="3" /></g><g fill="#ff7b7b"><circle cx="34" cy="22" r="3" /><circle cx="20" cy="43" r="3" /></g></svg>
  <span class="words"><b>Christmas game</b>{#if !compact}<span>Adding and letters</span>{/if}</span>
</a>

<style>
  a { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 16px; border-radius: 18px; background: #14496f; color: #fff; text-decoration: none; }
  svg { flex: none; }
  b { font-size: 18px; }
  .words { display: flex; flex-direction: column; line-height: 1.25; }
  .words span { font-size: 16px; font-weight: 600; }
  a.compact { min-height: 48px; padding: 6px 14px 6px 10px; }
  .compact b { font-size: 14px; }
</style>
