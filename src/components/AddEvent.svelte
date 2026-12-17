<script lang="ts">
  import { dayLabel, startOfDay, ymd } from '../lib/dates';
  import { hub } from '../lib/hub.svelte';
  let dlg: HTMLDialogElement;
  let title = $state('');
  let date = $state('');
  let allDay = $state(false);
  let start = $state('09:00');
  let end = $state('10:00');
  let calendarId = $state('');
  let error = $state('');
  let saving = $state(false);

  /** Next whole hour today, else 9am. */
  function suggestStart(day: Date): string {
    const now = new Date();
    if (ymd(day) !== ymd(now) || now.getHours() >= 22) return '09:00';
    return `${String(now.getHours() + 1).padStart(2, '0')}:00`;
  }
  function plusHour(hm: string): string {
    const [h, m] = hm.split(':').map(Number);
    return `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  $effect(() => {
    const day = hub.adding;
    if (day && !dlg.open) {
      title = '';
      date = ymd(day);
      allDay = false;
      start = suggestStart(day);
      end = plusHour(start);
      calendarId = hub.defaultCalendar?.id ?? '';
      error = '';
      dlg.showModal();
    }
    if (!day && dlg.open) dlg.close();
  });

  let lastStart = '';
  function startChanged() {
    // Keep the event an hour long unless the end has been set separately.
    if (!lastStart || end === plusHour(lastStart) || end <= start) end = plusHour(start);
    lastStart = start;
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving) return;
    saving = true;
    error = await hub.addEvent({ title, calendarId, date, allDay, start, end });
    saving = false;
    if (!error) hub.adding = null;
  }
  const heading = $derived(date ? dayLabel(new Date(date + 'T00:00'), startOfDay(new Date())) : '');
</script>

<dialog bind:this={dlg} onclose={() => (hub.adding = null)}>
  <form onsubmit={save}>
    <h3>Add event <small>{heading}</small></h3>
    {#if !hub.writable.length}
      <p class="warn">
        None of your calendars let this account add events. In Google Calendar, share the family calendar with this account and choose
        “Make changes to events”.
      </p>
    {/if}
    <label>What<input bind:value={title} placeholder="e.g. Swimming lessons" enterkeyhint="done" required /></label>
    <label>Day<input type="date" bind:value={date} required /></label>
    <label class="check"><input type="checkbox" bind:checked={allDay} /> All day</label>
    {#if !allDay}
      <div class="times">
        <label>From<input type="time" bind:value={start} onfocus={() => (lastStart = start)} onchange={startChanged} required /></label>
        <label>To<input type="time" bind:value={end} required /></label>
      </div>
    {/if}
    {#if hub.writable.length > 1}
      <label>Calendar
        <select bind:value={calendarId}>
          {#each hub.writable as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
      </label>
    {:else if hub.writable.length === 1}
      <p class="soft">Goes in {hub.writable[0].name}</p>
    {/if}
    {#if error}<p class="warn" role="alert">{error}</p>{/if}
    <div class="row">
      <button type="button" class="rbtn" onclick={() => (hub.adding = null)}>Cancel</button>
      <button class="rbtn on" disabled={saving || !calendarId}>{saving ? 'Adding…' : 'Add'}</button>
    </div>
  </form>
</dialog>

<style>
  dialog { border: 0; border-radius: 18px; padding: 20px; width: min(440px, 94vw); max-height: 90dvh; background: var(--bg); color: var(--ink); }
  dialog::backdrop { background: rgba(0, 0, 0, 0.45); }
  form { display: flex; flex-direction: column; gap: 12px; }
  h3 { margin: 0; font-size: 20px; display: flex; justify-content: space-between; align-items: baseline; }
  h3 small { font-size: 14px; font-weight: 500; color: var(--soft); }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 14px; font-weight: 600; color: var(--soft); }
  label.check { flex-direction: row; align-items: center; gap: 10px; color: var(--ink); font-size: 16px; font-weight: 500; }
  .check input { width: 22px; height: 22px; accent-color: var(--acc); }
  input:not([type='checkbox']), select { font-size: 16px; padding: 9px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--tile); min-height: 44px; color: var(--ink); font-weight: 400; }
  .times { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .row { justify-content: flex-end; }
  .warn { margin: 0; color: var(--acc); font-size: 14px; }
  .soft { margin: 0; color: var(--soft); font-size: 14px; }
  button:disabled { opacity: 0.6; }
</style>
