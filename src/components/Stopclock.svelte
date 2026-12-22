<script lang="ts">
  import { countdown } from '../lib/dinner';
  /** Milliseconds left, and how long the wait is altogether, which sets how much of the ring is left. */
  let { left, span }: { left: number; span: number } = $props();
  const R = 78;
  const ROUND = 2 * Math.PI * R;
  const part = $derived(Math.max(0, Math.min(1, left / Math.max(span, 1))));
  const text = $derived(countdown(left));
</script>

<svg viewBox="0 0 200 224" role="timer" aria-label={`${text} left`}>
  <rect x="88" y="4" width="24" height="12" rx="4" fill="var(--ink)" />
  <rect x="94" y="14" width="12" height="14" fill="var(--ink)" />
  <rect x="160" y="34" width="22" height="11" rx="4" transform="rotate(45 171 40)" fill="var(--ink)" />
  <circle cx="100" cy="122" r="94" fill="var(--ink)" />
  <circle cx="100" cy="122" r="86" fill="var(--bg)" />
  <circle cx="100" cy="122" r={R} fill="none" stroke="var(--line)" stroke-width="10" />
  <circle cx="100" cy="122" r={R} fill="none" stroke="var(--acc)" stroke-width="10" stroke-dasharray={`${part * ROUND} ${ROUND}`} transform="rotate(-90 100 122)" />
  <text x="100" y={text.length > 5 ? 134 : 137} text-anchor="middle" font-size={text.length > 5 ? 34 : 44} font-weight="800" fill="var(--ink)">{text}</text>
</svg>

<style>
  svg { width: 200px; height: 224px; display: block; }
  text { font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
</style>
