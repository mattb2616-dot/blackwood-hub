<script lang="ts">
  // Preview only: real Hive control arrives with Home Assistant (see docs/roadmap.md).
  let target = $state(20);
  let boost = $state(false);
  let water = $state(false);
</script>

<section class="tile">
  <h2>Heating <small>Hive · {boost ? 'Boost 1h' : 'Schedule'}</small></h2>
  <div class="row" style="justify-content:space-between">
    <div><div class="big">19.5°</div><small>now, set to {target.toFixed(1)}°</small></div>
    <div class="row">
      <button class="rbtn" aria-label="Cooler" onclick={() => (target = Math.max(7, target - 0.5))}>−</button>
      <button class="rbtn" aria-label="Warmer" onclick={() => (target = Math.min(25, target + 0.5))}>+</button>
    </div>
  </div>
  <div class="row">
    <button class="rbtn" class:on={boost} onclick={() => (boost = !boost)}>Boost heat</button>
    <button class="rbtn" class:on={water} onclick={() => (water = !water)}>Hot water</button>
  </div>
  <p class="preview">Preview: connects to Hive once Home Assistant is set up.</p>
</section>

<style>
  .big { font-size: 44px; font-weight: 800; letter-spacing: -0.02em; line-height: 1; font-variant-numeric: tabular-nums; }
  small { color: var(--soft); font-size: 13px; }
</style>
