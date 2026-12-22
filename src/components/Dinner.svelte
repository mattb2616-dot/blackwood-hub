<script lang="ts">
  import { dinner } from '../lib/dinner.svelte';
  import { duration, PLACES, dishPic, dishTemp, stepButton, stepDetail, stepTitle, stepVerb, type Dish, type Step } from '../lib/dinner';
  import DishPic from './DishPic.svelte';
  import Stopclock from './Stopclock.svelte';
  const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const plan = $derived(dinner.plan);
  const next = $derived(dinner.next);
  /** Other steps due at the same time as the next one. */
  const also = $derived(next && plan.started ? plan.steps.filter((s) => s !== next && !s.done && canMark(s) && Math.abs(s.at - next.at) < 60_000) : []);
  const canMark = (s: Step) => s.kind === 'in' || plan.steps.some((x) => x.key === `${s.dish.id}:in` && x.done);

  let editing = $state(false);
  let draft = $state<Dish[]>([]);
  let resetting = $state(false);
  function edit() {
    draft = dinner.state.dishes.v.map((d) => ({ ...d }));
    editing = true;
  }
  function save(e: SubmitEvent) {
    e.preventDefault();
    dinner.setDishes(
      draft.filter((d) => d.name.trim()).map((d) => ({ ...d, name: d.name.trim(), temp: d.temp || 0, mins: d.mins || 0, rest: d.rest || 0 }))
    );
    editing = false;
  }
  function reset() {
    if (resetting) dinner.reset();
    resetting = !resetting;
  }
</script>

<header>
  <a class="back" href="#home" aria-label="Back to Blackwood Hub">‹</a>
  <h1>Christmas dinner</h1>
  <span class="clock">{clock(dinner.now)}</span>
</header>

<main>
  {#if !dinner.sound}
    <button class="sound" onclick={() => dinner.enableSound()}><b>Turn on alert sound</b><span>Do this on each screen you want to hear it from</span></button>
  {/if}

  {#if dinner.push === 'off'}
    <button class="sound" disabled={dinner.pushBusy} onclick={() => dinner.enablePush()}><b>{dinner.pushBusy ? 'Turning on…' : 'Turn on phone notifications'}</b><span>Reminders arrive even when the app is closed. Do this on each phone</span></button>
  {:else if dinner.push === 'blocked'}
    <p class="foot">Notifications are blocked for Blackwood Hub on this phone. Allow them in Android’s Settings, under Apps, then come back here.</p>
  {:else if dinner.push === 'on'}
    <div class="row push"><b>Phone notifications are on</b>
      <button class="rbtn" disabled={dinner.pushBusy} onclick={dinner.testPush}>Send a test</button>
      <button class="rbtn" disabled={dinner.pushBusy} onclick={dinner.disablePush}>Turn off</button>
    </div>
  {/if}
  {#if dinner.pushNote}<p class="foot" role="status">{dinner.pushNote}</p>{/if}

  <section class="hero">
    <div class="top">
      <DishPic pic={next ? dishPic(next.dish.name) : 'pudding'} size={112} />
      {#if next && plan.started}<Stopclock left={next.at - dinner.now} span={dinner.wait} />{/if}
    </div>
    {#if !next}
      <p class="big">{plan.steps.length ? 'Everything’s done' : 'No dishes yet'}</p>
      {#if plan.ready}<p>{plan.ready > dinner.now ? `Ready to eat at ${clock(plan.ready)}` : 'Merry Christmas. Dinner’s ready.'}</p>{/if}
    {:else}
      <p>{#if plan.started}Next at <b>{clock(next.at)}</b>{:else}First{/if}</p>
      <p class="big">{stepTitle(next)}</p>
      {#each also as s (s.key)}<p class="also">{stepTitle(s)}</p>{/each}
      {#if !plan.started}
        <p>{next.dish.note}</p>
        <p>Tap the button once it’s going, and all the other times follow from there. Start now and you’ll eat at about <b>{clock(plan.ready!)}</b>.</p>
        <button class="go" onclick={() => dinner.mark(next)}>{stepButton(next)}</button>
      {/if}
    {/if}
  </section>

  <section class="tile">
    <h2>
      Timings
      {#if plan.started && plan.ready}<small>Ready to eat at {clock(plan.ready)}</small>
      {:else if plan.ready}<small>If you start now</small>{/if}
    </h2>
    <ol>
      {#each plan.steps as s (s.key)}
        <li class:done={s.done} class:next={s === next}>
          <span class="when"><DishPic pic={dishPic(s.dish.name)} size={52} /><span class="time">{clock(s.at)}</span></span>
          <span class="what">
            <b>{stepVerb(s)}: {s.dish.name}</b>
            <span>
              {#if s.kind === 'in' && s.dish.where !== 'Hob'}<strong>{dishTemp(s.dish)}.</strong>{' '}{/if}{stepDetail(s)}
              {#if s.kind === 'in' && s.dish.link}<a href={s.dish.link} target="_blank" rel="noopener">Recipe</a>{/if}
            </span>
            {#if s.kind === 'in' && s.clash.length && !s.done}<span class="clash">Shares {s.dish.where.toLowerCase()} with {s.clash.map((d) => `${d.name} (${d.temp}°C)`).join(', ')}</span>{/if}
          </span>
          {#if s.done}<button class="undo" onclick={() => dinner.mark(s, false)} aria-label={`Undo ${s.dish.name} ${s.kind}`}>✓ Undo</button>
          {:else if canMark(s) && (plan.started || s === next)}<button class="rbtn" onclick={() => dinner.mark(s)} aria-label={`${s.dish.name}: ${stepButton(s)}`}>{stepButton(s)}</button>{/if}
        </li>
      {/each}
    </ol>
    <div class="row">
      {#if !editing}<button class="rbtn" onclick={edit}>Change dishes</button>{/if}
      {#if plan.started}<button class="rbtn" onclick={reset}>{resetting ? 'Yes, clear the times' : 'Start again'}</button>{/if}
      {#if resetting}<button class="rbtn" onclick={() => (resetting = false)}>Keep going</button>{/if}
    </div>
  </section>

  {#if editing}
    <form class="tile" onsubmit={save}>
      <h2>Dishes</h2>
      {#each draft as d, i (d.id)}
        <fieldset>
          <label class="wide">Dish<input bind:value={d.name} /></label>
          <label class="wide">Where<select bind:value={d.where}>{#each PLACES as p (p)}<option>{p}</option>{/each}</select></label>
          <label>{d.where === 'Air fryer' ? '°C' : '°C (not fan)'}<input type="number" inputmode="numeric" min="0" max="300" disabled={d.where === 'Hob'} bind:value={d.temp} /></label>
          <label>Minutes cooking<input type="number" inputmode="numeric" min="1" max="900" bind:value={d.mins} /></label>
          <label>Done before eating (min)<input type="number" inputmode="numeric" min="0" max="300" bind:value={d.rest} /></label>
          <label class="wide">What to do<textarea rows="2" bind:value={d.note}></textarea></label>
          <button type="button" class="remove" onclick={() => draft.splice(i, 1)} aria-label={`Remove ${d.name || 'dish'}`}>Remove</button>
        </fieldset>
      {/each}
      <div class="row">
        <button type="button" class="rbtn" onclick={() => draft.push(dinner.blankDish())}>Add a dish</button>
        <button type="button" class="rbtn" onclick={() => (editing = false)}>Cancel</button>
        <button class="rbtn on">Save</button>
      </div>
    </form>
  {/if}

  <p class="foot">
    {dinner.shared ? 'Shared with every screen signed in to Blackwood Hub.' : 'Can’t reach Google, so changes are only on this screen for now.'}
    {dinner.awake ? 'This screen will stay on while the app is open.' : dinner.push === 'on' ? '' : 'Keep this screen on and the app open to get alerts.'}
  </p>
</main>

<style>
  header { background: var(--acc-deep); color: #fff; display: flex; align-items: center; gap: 8px; padding: max(8px, env(safe-area-inset-top)) 16px 8px 6px; position: sticky; top: 0; z-index: 5; }
  .back { width: 48px; height: 48px; display: grid; place-items: center; font-size: 38px; line-height: 1; color: #fff; text-decoration: none; }
  h1 { margin: 0; flex: 1; font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
  .clock { font-size: 24px; font-weight: 800; font-variant-numeric: tabular-nums; }
  main { display: flex; flex-direction: column; gap: 12px; max-width: 760px; margin: 0 auto; padding: 14px 14px 110px; }
  p { margin: 0; }
  .sound { display: flex; flex-direction: column; border: 2px solid var(--acc-deep); border-radius: 18px; background: none; padding: 12px 16px; text-align: left; }
  .sound b { font-size: 18px; }
  .sound span { color: var(--soft); font-size: 15px; }
  .hero { padding: 10px 4px; font-size: 18px; display: flex; flex-direction: column; gap: 6px; }
  .big { font-size: clamp(30px, 6vw, 42px); font-weight: 800; line-height: 1.12; letter-spacing: -0.02em; }
  .also { font-size: 24px; font-weight: 800; line-height: 1.2; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .go { border: 0; border-radius: 16px; background: var(--acc-deep); color: #fff; font-size: 24px; font-weight: 800; min-height: 68px; margin-top: 6px; }
  ol { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  .when { width: 56px; flex: none; display: flex; flex-direction: column; align-items: center; }
  li.done .when { opacity: 0.5; }
  .time { font-size: 17px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .what { flex: 1; display: flex; flex-direction: column; font-size: 15px; color: var(--soft); }
  .what b { font-size: 17px; color: var(--ink); }
  li.done b { text-decoration: line-through; color: var(--soft); }
  .clash { color: var(--ink); }
  .undo { border: 0; background: none; color: var(--soft); min-height: 44px; font-size: 15px; flex: none; }
  li .rbtn { flex: none; }
  li.next .rbtn { border-color: var(--acc-deep); border-width: 2px; }
  input, select { font-size: 16px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); min-height: 44px; width: 100%; }
  textarea { font: inherit; font-size: 16px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); width: 100%; }
  .what strong { color: var(--ink); }
  .what a { color: inherit; font-weight: 700; }
  fieldset { border: 0; border-bottom: 1px solid var(--line); margin: 0; padding: 8px 0 14px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; align-items: end; }
  fieldset label { font-size: 14px; color: var(--soft); }
  .wide { grid-column: 1 / -1; }
  .remove { grid-column: 1 / -1; justify-self: start; border: 0; background: none; color: var(--soft); text-decoration: underline; min-height: 44px; padding: 0; }
  .push { padding: 0 4px; }
  .push b { flex: 1; }
  .foot { font-size: 14px; color: var(--soft); padding: 0 4px; }
</style>
