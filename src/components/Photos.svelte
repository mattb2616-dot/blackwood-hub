<script lang="ts">
  // Sample scenes for now. Real family photos come from a folder or album later (see docs/roadmap.md).
  const scenes = [
    ['Beach day', '#3fa7d6', '#f6d58e', '#e9b04f'],
    ['Woodland walk', '#9cc5a1', '#4c7a4c', '#2e4d2f'],
    ['Snow day', '#c9d8e8', '#ffffff', '#8aa2bd'],
    ['Sunset', '#ff8a5b', '#ffcf70', '#7a3b69'],
    ['Garden', '#bde4f4', '#7cc576', '#4c9a2a']
  ];
  let i = $state(0);
  $effect(() => {
    const t = setInterval(() => (i = (i + 1) % scenes.length), 12_000);
    return () => clearInterval(t);
  });
  const s = $derived(scenes[i]);
</script>

<section class="tile">
  <h2>Photos <small>tap for next</small></h2>
  <button class="photo" onclick={() => (i = (i + 1) % scenes.length)} aria-label="Next photo">
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={s[1]} /><stop offset="1" stop-color={s[2]} /></linearGradient></defs>
      <rect width="400" height="260" fill="url(#sky)" />
      <circle cx={300 - i * 40} cy="70" r="32" fill="#fff" opacity=".75" />
      <path d={`M0 190 Q90 ${120 + i * 8} 190 175 T400 160 V260 H0z`} fill={s[3]} />
      <path d="M0 225 Q120 190 240 220 T400 210 V260 H0z" fill={s[3]} opacity=".7" />
    </svg>
    <span>{s[0]} · sample photo</span>
  </button>
</section>

<style>
  .photo { flex: 1; border: 0; padding: 0; border-radius: 12px; overflow: hidden; position: relative; min-height: 160px; background: #ccc; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  span { position: absolute; left: 10px; bottom: 8px; color: #fff; font-weight: 600; font-size: 14px; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6); }
</style>
