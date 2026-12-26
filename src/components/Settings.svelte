<script lang="ts">
  import { hub, type Layout, type View } from '../lib/hub.svelte';
  import { LIST_NAMES, preloadGoogle } from '../lib/google';
  import { photos, MAX_PHOTOS } from '../lib/photos.svelte';
  import { todoist, DEFAULT_FILTER } from '../lib/todoist.svelte';
  import { weather } from '../lib/weather.svelte';
  import { energy, fuelNote, meterLines } from '../lib/energy.svelte';
  let octKey = $state('');
  let octAccount = $state('');
  async function connectEnergy() {
    if (await energy.connect(octKey, octAccount)) octKey = '';
  }
  let postcode = $state(weather.place?.postcode ?? '');
  let tdToken = $state(todoist.saved?.token ?? '');
  let tdFilter = $state(todoist.saved?.filter ?? DEFAULT_FILTER);
  let plan = $state('');
  let planNote = $state('');
  let planBusy = $state(false);
  async function openPlan(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (file) plan = await file.text();
    input.value = ''; // so that choosing the same file again works
  }
  async function savePlan(text: string) {
    planBusy = true;
    planNote = 'Saving…';
    const error = await hub.saveRuns(text);
    planNote = error || (text ? 'Saved. Every screen signed in to this Google account will show it.' : 'Removed.');
    if (!error) plan = '';
    planBusy = false;
  }
  let { open = $bindable(false) }: { open: boolean } = $props();
  let dlg: HTMLDialogElement;
  $effect(() => {
    if (open && !dlg.open) {
      dlg.showModal();
      preloadGoogle();
    }
    if (!open && dlg.open) dlg.close();
  });
  const layouts: [Layout, string][] = [['planner', 'Planner'], ['kitchen', 'Kitchen'], ['calm', 'Calm']];
  const views: [View, string][] = [['auto', 'Automatic'], ['wall', 'Wall screen'], ['phone', 'Phone']];
  function tweak(id: string, key: 'name' | 'colour' | 'show', value: string | boolean) {
    hub.settings.people[id] = { ...hub.settings.people[id], [key]: value };
    hub.saveSettings();
  }
</script>

<dialog bind:this={dlg} onclose={() => (open = false)}>
  <h3>Settings</h3>

  <h4>Google account</h4>
  {#if hub.source.kind === 'google' || hub.settings.connected}
    <p>Connected. Calendars come from this account, and the lists are kept in Google Tasks (To-dos is the list called “{LIST_NAMES.jobs}” there).</p>
    <button class="rbtn" onclick={() => hub.disconnect()}>Disconnect</button>
  {:else if hub.canConnect}
    <p>Showing sample data. Sign in with the family Google account to see your real calendar and lists.</p>
    <button class="rbtn on" onclick={() => hub.connect()}>Connect Google</button>
  {:else}
    <p>Showing sample data. Google isn’t set up for this copy of the app yet.</p>
  {/if}

  <h4>Photos</h4>
  <p>
    {photos.ids.length ? `${photos.ids.length} photo${photos.ids.length === 1 ? '' : 's'} saved on this device.` : 'Using sample pictures.'}
    Choose photos from any Google account. Copies are kept on this device only (up to {MAX_PHOTOS}).
  </p>
  <div class="row">
    {#if photos.ready}
      <button class="rbtn on" disabled={photos.busy} onclick={() => photos.pick()}>Open Google Photos</button>
    {:else}
      <button class="rbtn on" disabled={photos.busy} onclick={() => photos.connect()}>Connect Google Photos</button>
    {/if}
    {#if photos.ids.length}<button class="rbtn" disabled={photos.busy} onclick={() => photos.clear()}>Remove all</button>{/if}
  </div>
  {#if photos.status}<p class="note" role="status">{photos.status}</p>{/if}

  <h4>My tasks (Todoist)</h4>
  <p>Shows your own Todoist tasks on this device only. Find your API token in Todoist: Settings &gt; Integrations &gt; Developer.</p>
  <label class="field">API token <input type="password" bind:value={tdToken} autocomplete="off" placeholder="Paste your Todoist API token" /></label>
  <label class="field">Show <input type="text" bind:value={tdFilter} placeholder={DEFAULT_FILTER} /></label>
  <div class="row">
    <button class="rbtn on" onclick={() => todoist.save(tdToken, tdFilter)}>{todoist.on ? 'Update' : 'Show My tasks'}</button>
    {#if todoist.on}<button class="rbtn" onclick={() => { tdToken = ''; todoist.save('', ''); }}>Turn off</button>{/if}
  </div>
  {#if todoist.error}<p class="note" role="status">{todoist.error}</p>{/if}

  <h4>Running plan</h4>
  <p>
    {hub.runs.length ? `${hub.runs.length} week${hub.runs.length === 1 ? '' : 's'} saved.` : 'Shows this week’s planned runs.'}
    Choose the plan file or paste its text. It’s kept in the family Google account, in a Google Tasks list called “Running plan”.
  </p>
  <label class="field">Plan file <input type="file" accept=".txt,text/plain" onchange={(e) => openPlan(e.currentTarget)} /></label>
  <label class="field">Plan text <textarea rows="4" bind:value={plan} placeholder="2027-03-01 | Week 1 | 20 mi&#10;Mon | Easy | 5 mi easy"></textarea></label>
  <div class="row">
    <button class="rbtn on" disabled={planBusy || !plan.trim()} onclick={() => savePlan(plan)}>{hub.runs.length ? 'Replace plan' : 'Save plan'}</button>
    {#if hub.runs.length}<button class="rbtn" disabled={planBusy} onclick={() => savePlan('')}>Remove plan</button>{/if}
  </div>
  {#if planNote}<p class="note" role="status">{planNote}</p>{/if}

  <h4>Electricity and gas (Octopus)</h4>
  {#if !energy.available}
    <p>Shows what your energy costs each day. Connect Google first: the setup is shared with every screen on that account.</p>
  {:else}
    {#if energy.data}
      <p>Connected. {fuelNote('electricity', energy.data)} {fuelNote('gas', energy.data)}</p>
      <ul class="meters">{#each [...meterLines('electricity', energy.data), ...meterLines('gas', energy.data)] as line, i (i)}<li>{line}</li>{/each}</ul>
    {:else}
      <p>
        Shows what your energy costs each day. In your Octopus account on the web, find your API key and your account number (it starts with A-),
        and paste them here once. They’re locked before being saved to the family Google account, so every screen can use them.
      </p>
    {/if}
    <label class="field">Octopus API key <input type="password" bind:value={octKey} autocomplete="off" placeholder="sk_live_…" /></label>
    <label class="field">Account number <input type="text" bind:value={octAccount} autocomplete="off" autocapitalize="characters" placeholder="A-1234ABCD" /></label>
    <div class="row">
      <button class="rbtn on" disabled={energy.busy || !octKey.trim() || !octAccount.trim()} onclick={connectEnergy}>{energy.busy ? 'Checking…' : energy.on ? 'Update' : 'Connect Octopus'}</button>
      {#if energy.on}<button class="rbtn" disabled={energy.busy} onclick={() => energy.disconnect()}>Turn off</button>{/if}
    </div>
    {#if energy.error}<p class="note" role="status">{energy.error}</p>{/if}
  {/if}

  <h4>Weather</h4>
  <p>
    {#if weather.place}Forecast for {weather.place.name} ({weather.place.postcode}){weather.forecast ? `, from the ${weather.forecast.source}` : ''}.
    {:else}Type your postcode (or just the first half) to show today’s and tomorrow’s forecast.{/if}
    Saved on this device.
  </p>
  <label class="field">Postcode <input type="text" bind:value={postcode} autocomplete="postal-code" placeholder="e.g. SW1A 1AA" /></label>
  <div class="row">
    <button class="rbtn on" disabled={weather.busy} onclick={() => weather.setPostcode(postcode)}>{weather.place ? 'Update' : 'Show weather'}</button>
    {#if weather.place}<button class="rbtn" onclick={() => { postcode = ''; weather.setPostcode(''); }}>Turn off</button>{/if}
  </div>
  {#if weather.error}<p class="note" role="status">{weather.error}</p>{/if}

  <h4>Screen</h4>
  <div class="row">{#each views as [v, label]}<button class="rbtn" class:on={hub.settings.view === v} onclick={() => { hub.settings.view = v; hub.saveSettings(); }}>{label}</button>{/each}</div>
  <h4>Wall layout</h4>
  <div class="row">{#each layouts as [l, label]}<button class="rbtn" class:on={hub.settings.layout === l} onclick={() => { hub.settings.layout = l; hub.saveSettings(); }}>{label}</button>{/each}</div>

  <h4>People and calendars</h4>
  {#each hub.people as p (p.id)}
    <label class="person">
      <input type="checkbox" checked={p.show} onchange={(e) => { tweak(p.id, 'show', e.currentTarget.checked); hub.refresh(); }} aria-label={`Show ${p.name}`} />
      <input type="color" value={p.colour} oninput={(e) => tweak(p.id, 'colour', e.currentTarget.value)} aria-label={`Colour for ${p.name}`} />
      <input type="text" value={p.name} onchange={(e) => tweak(p.id, 'name', e.currentTarget.value || p.name)} aria-label="Name" />
    </label>
  {/each}

  <p style="text-align:right;margin-top:16px"><button class="rbtn" onclick={() => (open = false)}>Done</button></p>
</dialog>

<style>
  dialog { border: 0; border-radius: 18px; padding: 20px; width: min(560px, 94vw); max-height: 90dvh; background: var(--bg); color: var(--ink); }
  dialog::backdrop { background: rgba(0, 0, 0, 0.45); }
  h3 { margin: 0 0 4px; font-size: 22px; }
  h4 { margin: 18px 0 8px; font-size: 15px; color: var(--soft); font-weight: 600; }
  p { margin: 0 0 10px; font-size: 15px; }
  .field { display: flex; flex-direction: column; gap: 4px; font-size: 14px; color: var(--soft); margin-bottom: 8px; }
  .field input, .field textarea { font: inherit; font-size: 16px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); }
  .meters { margin: 0 0 10px; padding-left: 20px; font-size: 14px; color: var(--soft); }
  .note { margin-top: 8px; color: var(--soft); }
  .person { display: flex; gap: 10px; align-items: center; margin: 6px 0; }
  .person input[type='text'] { flex: 1; font-size: 16px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); }
  .person input[type='color'] { width: 44px; height: 36px; border: 0; background: none; padding: 0; }
  .person input[type='checkbox'] { width: 22px; height: 22px; accent-color: var(--acc); }
</style>
