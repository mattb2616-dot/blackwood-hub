<script lang="ts">
  import type { DishPic } from '../lib/dinner';
  let { pic, size = 56 }: { pic: DishPic; size?: number } = $props();
</script>

{#snippet face(x: number, y: number, s = 1)}
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle cx="-9" cy="0" r="3.4" fill="#2a1a14" /><circle cx="9" cy="0" r="3.4" fill="#2a1a14" />
    <circle cx="-8" cy="-1.2" r="1.1" fill="#fff" /><circle cx="10" cy="-1.2" r="1.1" fill="#fff" />
    <circle cx="-15" cy="6" r="3.6" fill="#f2705e" opacity="0.6" /><circle cx="15" cy="6" r="3.6" fill="#f2705e" opacity="0.6" />
    <path d="M-6 5Q0 13 6 5Z" fill="#7a1f1a" stroke="#2a1a14" stroke-width="1.6" stroke-linejoin="round" />
  </g>
{/snippet}

{#snippet hat(x: number, y: number, turn = 0, s = 1)}
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <path d="M-17 0Q-13 -27 8 -27Q23 -25 27 -10Q17 -17 11 -13Q16 -7 17 0Z" fill="#d8322a" stroke="#8d1a15" stroke-width="1.5" />
    <rect x="-21" y="-5" width="42" height="10" rx="5" fill="#fff" stroke="#c9c3ba" stroke-width="1.2" />
    <circle cx="27" cy="-8" r="6" fill="#fff" stroke="#c9c3ba" stroke-width="1.2" />
  </g>
{/snippet}

<svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
  {#if pic === 'potato'}
    <path d="M20 62Q14 36 40 31Q70 25 82 46Q92 70 70 85Q42 97 26 82Q21 74 20 62Z" fill="#e6a63c" stroke="#a8691a" stroke-width="2.5" />
    <path d="M28 48Q34 38 47 37" fill="none" stroke="#f8d68c" stroke-width="5" stroke-linecap="round" />
    <path d="M30 80q5 3 10 2M66 78q6-2 8-7M76 52l3 5" fill="none" stroke="#b8741c" stroke-width="3" stroke-linecap="round" />
    {@render face(51, 58, 1.15)}{@render hat(56, 32, 10)}
  {:else if pic === 'pot'}
    <path d="M36 18q-5-6 0-11M50 15q-5-6 0-11M64 18q-5-6 0-11" fill="none" stroke="#9fb4c2" stroke-width="3.5" stroke-linecap="round" />
    <ellipse cx="36" cy="42" rx="15" ry="13" fill="#f0cf7a" stroke="#a8842f" stroke-width="2" /><ellipse cx="64" cy="41" rx="16" ry="14" fill="#f0cf7a" stroke="#a8842f" stroke-width="2" />
    <circle cx="31" cy="38" r="2.2" fill="#2a1a14" /><circle cx="40" cy="38" r="2.2" fill="#2a1a14" /><circle cx="59" cy="37" r="2.2" fill="#2a1a14" /><circle cx="69" cy="37" r="2.2" fill="#2a1a14" />
    <path d="M10 56h-6M90 56h6" stroke="#8d1a15" stroke-width="7" stroke-linecap="round" />
    <path d="M12 46H88V78Q88 92 74 92H26Q12 92 12 78Z" fill="#d8322a" stroke="#8d1a15" stroke-width="2.5" />
    <rect x="8" y="43" width="84" height="8" rx="4" fill="#f0eee9" stroke="#8b8780" stroke-width="2" />
    {@render face(50, 68, 1.2)}
  {:else if pic === 'meat'}
    <ellipse cx="50" cy="83" rx="43" ry="9" fill="#fff" stroke="#a9b7bf" stroke-width="2.5" />
    <path d="M16 78Q12 42 46 36Q82 32 86 64Q87 76 80 80Q48 88 16 78Z" fill="#b5602f" stroke="#6f3213" stroke-width="2.5" />
    <path d="M26 54q6-9 16-11M70 46q8 4 9 12" fill="none" stroke="#dc935a" stroke-width="5" stroke-linecap="round" />
    <path d="M22 72q6-5 12 0t12 0M56 76q6-5 12 0t10-2" fill="none" stroke="#7d3a18" stroke-width="3" stroke-linecap="round" />
    <path d="M10 82q8-10 15-2q-7 7-15 2ZM90 82q-8-10-15-2q7 7 15 2Z" fill="#4d9a3f" stroke="#2c6424" stroke-width="1.5" />
    {@render face(51, 60, 1.15)}{@render hat(50, 37, -4)}
  {:else if pic === 'stuffing'}
    <circle cx="28" cy="70" r="20" fill="#a96a35" stroke="#66390f" stroke-width="2.5" /><circle cx="73" cy="70" r="20" fill="#a96a35" stroke="#66390f" stroke-width="2.5" />
    <circle cx="50" cy="54" r="26" fill="#c58142" stroke="#66390f" stroke-width="2.5" />
    <g fill="#c62b38"><circle cx="19" cy="72" r="3.4" /><circle cx="82" cy="75" r="3.4" /><circle cx="37" cy="41" r="3.2" /><circle cx="64" cy="72" r="3.2" /></g>
    <g fill="#4d8a3a"><circle cx="30" cy="82" r="2.3" /><circle cx="72" cy="61" r="2.3" /><circle cx="68" cy="44" r="2.3" /><circle cx="35" cy="67" r="2.3" /></g>
    {@render face(50, 54, 1.1)}{@render hat(50, 30, 6)}
  {:else if pic === 'pig'}
    <g transform="rotate(-14 50 60)">
      <rect x="6" y="43" width="88" height="34" rx="17" fill="#d98a5b" stroke="#8a4520" stroke-width="2.5" />
      <path d="M54 41L68 41L62 79L48 79ZM74 42L85 45L80 77L69 79Z" fill="#c8433d" stroke="#7f1f1c" stroke-width="2" stroke-linejoin="round" />
      <path d="M61 42L55 78M79 44L74 78" stroke="#f6c3b0" stroke-width="3" />
      <path d="M14 45l1-11 9 8ZM35 42l9-8 1 11Z" fill="#eda487" stroke="#8a4520" stroke-width="2" stroke-linejoin="round" />
      <circle cx="21" cy="56" r="3.2" fill="#2a1a14" /><circle cx="39" cy="56" r="3.2" fill="#2a1a14" />
      <ellipse cx="30" cy="64" rx="8" ry="5.5" fill="#f4b8a0" stroke="#8a4520" stroke-width="1.8" /><circle cx="27" cy="64" r="1.6" fill="#8a4520" /><circle cx="33" cy="64" r="1.6" fill="#8a4520" />
    </g>
    {@render hat(24, 48, -18, 0.72)}
  {:else if pic === 'sprout'}
    <circle cx="50" cy="60" r="32" fill="#7fb842" stroke="#3f6d1d" stroke-width="2.5" />
    <path d="M50 92Q14 86 20 46Q34 56 38 90ZM50 92Q86 86 80 46Q66 56 62 90Z" fill="#a3d160" stroke="#3f6d1d" stroke-width="2.2" stroke-linejoin="round" />
    <path d="M24 56q8 14 11 30M76 56q-8 14-11 30M50 33v10" fill="none" stroke="#e0f2b8" stroke-width="2.5" stroke-linecap="round" />
    {@render face(50, 59, 1.1)}{@render hat(50, 31, -8)}
  {:else if pic === 'fat'}
    <path d="M34 30q-5-6 0-12M50 26q-5-6 0-12M66 30q-5-6 0-12" fill="none" stroke="#b9a596" stroke-width="3.5" stroke-linecap="round" />
    <path d="M14 48H4v10h12M86 48h10v10H84" fill="none" stroke="#59656d" stroke-width="5" stroke-linejoin="round" />
    <path d="M10 44H90L82 84Q81 88 76 88H24Q19 88 18 84Z" fill="#8b9aa3" stroke="#59656d" stroke-width="2.5" stroke-linejoin="round" />
    <ellipse cx="50" cy="45" rx="40" ry="10" fill="#f6c445" stroke="#59656d" stroke-width="2.5" />
    <path d="M24 43q8-4 16-3" fill="none" stroke="#fdeaa8" stroke-width="3.5" stroke-linecap="round" /><circle cx="62" cy="47" r="3" fill="#fdeaa8" /><circle cx="72" cy="43" r="2" fill="#fdeaa8" />
    {@render face(50, 68, 1.05)}
  {:else if pic === 'gravy'}
    <path d="M78 46Q98 42 93 60Q89 72 74 70" fill="none" stroke="#a9b7bf" stroke-width="7" stroke-linecap="round" />
    <path d="M6 36Q20 38 24 44H80Q82 78 54 80H46Q22 78 20 56Q16 46 6 36Z" fill="#fff" stroke="#8fa0a9" stroke-width="2.5" stroke-linejoin="round" />
    <path d="M12 38Q22 40 26 45H79Q76 52 52 52Q26 52 12 38Z" fill="#7b4119" />
    <path d="M9 40q-5 9 0 12q5-3 0-12Z" fill="#7b4119" />
    <path d="M36 80H66L71 90H31Z" fill="#fff" stroke="#8fa0a9" stroke-width="2.5" stroke-linejoin="round" />
    <path d="M42 34q-5-6 0-12M56 34q-5-6 0-12" fill="none" stroke="#b9a596" stroke-width="3.5" stroke-linecap="round" />
    {@render face(50, 62, 0.95)}
  {:else}
    <ellipse cx="50" cy="88" rx="38" ry="7" fill="#fff" stroke="#a9b7bf" stroke-width="2.5" />
    <circle cx="50" cy="58" r="30" fill="#6b3a22" stroke="#3a1c0d" stroke-width="2.5" />
    <path d="M22 48Q26 26 50 26Q74 26 78 48Q74 56 69 48Q63 42 59 50Q53 60 47 50Q42 42 37 50Q30 58 22 48Z" fill="#fff7e6" stroke="#cbbd9e" stroke-width="2" />
    <path d="M49 24Q32 10 26 22Q34 30 49 24ZM51 24Q68 10 74 22Q66 30 51 24Z" fill="#3f8f3a" stroke="#245c20" stroke-width="1.8" />
    <circle cx="46" cy="24" r="4.5" fill="#d8322a" /><circle cx="54" cy="24" r="4.5" fill="#d8322a" /><circle cx="50" cy="17" r="4.5" fill="#d8322a" />
    {@render face(50, 67, 1.05)}
  {/if}
</svg>

<style>
  svg { display: block; flex: none; }
</style>
