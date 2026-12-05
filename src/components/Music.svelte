<script lang="ts">
  // Preview only: real Sonos control arrives with Home Assistant (see docs/roadmap.md).
  const rooms = ['Kitchen', 'Living room', 'Kids room'];
  const tracks = ['Saturday Kitchen Mix', 'Morning Coffee', 'Family Favourites', 'Chilled Evening'];
  let room = $state(0);
  let track = $state(0);
  let playing = $state(true);
  let volume = $state(35);
</script>

<section class="tile">
  <h2>Music <small>Sonos</small></h2>
  <select bind:value={room} aria-label="Room">
    {#each rooms as r, i}<option value={i}>{r}</option>{/each}
  </select>
  <div class="np"><div class="art"></div><div><b>{tracks[track]}</b><span>Sonos favourite</span></div></div>
  <div class="row">
    <button class="rbtn" aria-label="Previous" onclick={() => (track = (track + tracks.length - 1) % tracks.length)}>⏮</button>
    <button class="rbtn on" aria-label={playing ? 'Pause' : 'Play'} onclick={() => (playing = !playing)}>{playing ? '❚❚' : '▶'}</button>
    <button class="rbtn" aria-label="Next" onclick={() => (track = (track + 1) % tracks.length)}>⏭</button>
  </div>
  <input type="range" min="0" max="100" bind:value={volume} aria-label="Volume" />
  <p class="preview">Preview: connects to Sonos once Home Assistant is set up.</p>
</section>

<style>
  select { border: 1px solid var(--line); background: var(--bg); border-radius: 10px; padding: 8px; font-size: 15px; }
  .np { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 12px; align-items: center; }
  .art { width: 56px; height: 56px; border-radius: 10px; background: linear-gradient(135deg, #ff5a3c, #ffb347); }
  b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  span { font-size: 13px; color: var(--soft); }
  input { width: 100%; accent-color: var(--acc); min-height: 32px; }
</style>
