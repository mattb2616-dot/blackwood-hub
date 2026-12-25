<script lang="ts">
  // The children's Christmas games: pages of their own (public/games) that open in place of the app.
  let { game, compact = false }: { game: 'christmas' | 'poo'; compact?: boolean } = $props();
  const GAMES = {
    christmas: { href: 'games/christmas/?hub', name: 'Christmas game', about: 'Adding and letters' },
    poo: { href: 'games/reindeer-poo/?hub', name: 'Reindeer poo patrol', about: 'Catch it in the bucket' }
  };
  const g = $derived(GAMES[game]);
</script>

<a href={g.href} class:compact class:poo={game === 'poo'}>
  <svg viewBox="0 0 60 60" width={compact ? 40 : 48} height={compact ? 40 : 48} aria-hidden="true">{#if game === 'poo'}<path fill="#a9682f" d="M4 50c0-10 7-12 9-13-5-10 4-14 7-15-1-8 8-9 9-14 8 4 10 9 7 14 9 1 12 9 8 15 8 1 13 6 13 13 0 6-9 7-27 7S4 56 4 50z" /><circle cx="23" cy="42" r="6" fill="#fff" /><circle cx="38" cy="42" r="6" fill="#fff" /><circle cx="24" cy="43" r="3" fill="#2b1206" /><circle cx="37" cy="43" r="3" fill="#2b1206" /><path fill="#fff" d="M24 50q6 6 13 0z" />{:else}<path fill="#7a4a24" d="M26 46h8v10h-8z" /><path fill="#2fb380" d="M30 6l14 18h-6l11 14h-6l9 11H8l9-11h-6l11-14h-6z" /><g fill="#ffd45e"><circle cx="30" cy="7" r="5" /><circle cx="24" cy="32" r="3" /><circle cx="38" cy="42" r="3" /></g><g fill="#ff7b7b"><circle cx="34" cy="22" r="3" /><circle cx="20" cy="43" r="3" /></g>{/if}</svg>
  <span class="words"><b>{g.name}</b>{#if !compact}<span>{g.about}</span>{/if}</span>
</a>

<style>
  a { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 16px; border-radius: 18px; background: #14496f; color: #fff; text-decoration: none; }
  a.poo { background: #12706f; }
  svg { flex: none; }
  b { font-size: 18px; }
  .words { display: flex; flex-direction: column; line-height: 1.25; }
  .words span { font-size: 16px; font-weight: 600; }
  a.compact { min-height: 48px; padding: 6px 14px 6px 10px; }
  .compact b { font-size: 14px; }
</style>
