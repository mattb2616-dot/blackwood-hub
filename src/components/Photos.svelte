<script lang="ts">
  import { photos, shuffled } from '../lib/photos.svelte';

  // Sample scenes, shown until family photos are added in Settings.
  const scenes = [
    ['Beach day', '#3fa7d6', '#f6d58e', '#e9b04f'],
    ['Woodland walk', '#9cc5a1', '#4c7a4c', '#2e4d2f'],
    ['Snow day', '#c9d8e8', '#ffffff', '#8aa2bd'],
    ['Sunset', '#ff8a5b', '#ffcf70', '#7a3b69'],
    ['Garden', '#bde4f4', '#7cc576', '#4c9a2a']
  ];
  const real = $derived(photos.ids.length > 0);
  let order = $state<string[]>([]);
  let i = $state(0);
  let url = $state('');
  let taken = $state('');

  $effect(() => {
    photos.load();
  });
  // A fresh random order whenever the set of photos changes.
  $effect(() => {
    order = shuffled(photos.ids);
    i = 0;
  });
  const count = $derived(real ? order.length : scenes.length);
  const next = () => (i = (i + 1) % Math.max(1, count));
  $effect(() => {
    const t = setInterval(next, real ? 15_000 : 12_000);
    return () => clearInterval(t);
  });
  // Load the current photo from the device and show it.
  $effect(() => {
    const id = order[i];
    if (!real || !id) return;
    let made = '';
    let live = true;
    photos.get(id).then((p) => {
      if (!live || !p) return;
      made = URL.createObjectURL(p.blob);
      url = made;
      taken = new Date(p.taken).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    });
    return () => {
      live = false;
      // Keep the old picture until the new one is ready, then let it go.
      setTimeout(() => made && URL.revokeObjectURL(made), 2000);
    };
  });
  const s = $derived(scenes[i % scenes.length]);
</script>

<section class="tile">
  <h2>Photos <small>{real ? 'tap for next' : 'add yours in Settings'}</small></h2>
  <button class="photo" onclick={next} aria-label="Next photo">
    {#if real}
      {#if url}<img src={url} alt="" />{/if}
      {#if taken}<span>{taken}</span>{/if}
    {:else}
      <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={s[1]} /><stop offset="1" stop-color={s[2]} /></linearGradient></defs>
        <rect width="400" height="260" fill="url(#sky)" />
        <circle cx={300 - (i % scenes.length) * 40} cy="70" r="32" fill="#fff" opacity=".75" />
        <path d={`M0 190 Q90 ${120 + (i % scenes.length) * 8} 190 175 T400 160 V260 H0z`} fill={s[3]} />
        <path d="M0 225 Q120 190 240 220 T400 210 V260 H0z" fill={s[3]} opacity=".7" />
      </svg>
      <span>{s[0]} · sample photo</span>
    {/if}
  </button>
</section>

<style>
  .photo { flex: 1; border: 0; padding: 0; border-radius: 12px; overflow: hidden; position: relative; min-height: 160px; background: #222; }
  svg, img { position: absolute; inset: 0; width: 100%; height: 100%; }
  img { object-fit: cover; }
  span { position: absolute; left: 10px; bottom: 8px; color: #fff; font-weight: 600; font-size: 14px; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6); }
</style>
