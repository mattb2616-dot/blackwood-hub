<script lang="ts">
  let now = $state(new Date());
  $effect(() => {
    const t = setInterval(() => (now = new Date()), 1000);
    return () => clearInterval(t);
  });
</script>

<div class="clock">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>

<style>
  /* Sizes are set with media queries because the fridge's browser doesn't know clamp(). */
  .clock { flex: none; font-size: 64px; font-weight: 800; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; white-space: nowrap; }
  @media (min-width: 600px) { .clock { font-size: 104px; } }
  /* Smaller wall screens: leave room for the weather and buttons beside it. */
  @media (min-width: 1100px) and (max-width: 1599px) { .clock { font-size: 80px; } }
</style>
