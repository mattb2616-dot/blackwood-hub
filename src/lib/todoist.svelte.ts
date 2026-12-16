/*
 * "My tasks": a personal Todoist list, shown only on devices where someone has pasted their Todoist API token.
 * The token stays on this device (localStorage). Todoist's API allows calls straight from the browser.
 */

const API = 'https://api.todoist.com/api/v1';
const KEY = 'bh-todoist';
export const DEFAULT_FILTER = 'overdue | next 7 days';

export interface TodoTask {
  id: string;
  content: string;
  due: string | null;
  done: boolean;
}

interface Saved {
  token: string;
  filter: string;
}

interface ApiTask {
  id: string;
  content: string;
  due?: { date?: string; string?: string } | null;
}

/** "2026-12-07" or "2026-12-07T09:00:00" -> "Today", "Tomorrow", "Overdue", "Mon 14" */
export function dueLabel(date: string | undefined | null, now = new Date()): string | null {
  if (!date) return null;
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const due = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return due.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
}

/** Overdue first, then by date, then undated. */
export function byDue(a: TodoTask, b: TodoTask): number {
  return Number(a.done) - Number(b.done) || (a.due ?? '9999').localeCompare(b.due ?? '9999');
}

class Todoist {
  saved = $state<Saved | null>(load());
  tasks = $state<TodoTask[]>([]);
  error = $state('');
  private timer: ReturnType<typeof setInterval> | undefined;

  get on() {
    return !!this.saved?.token;
  }

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.saved!.token}`, 'Content-Type': 'application/json', ...init.headers }
    });
    if (res.status === 401 || res.status === 403) throw new Error('Todoist didn’t accept the token. Check it in Settings.');
    if (!res.ok) throw new Error(`Todoist returned ${res.status}`);
    return res.status === 204 ? (undefined as T) : res.json();
  }

  async refresh() {
    if (!this.on) return;
    try {
      const out: ApiTask[] = [];
      let cursor = '';
      do {
        const q = new URLSearchParams({ query: this.saved!.filter || DEFAULT_FILTER, limit: '200', ...(cursor ? { cursor } : {}) });
        const r = await this.api<{ results?: ApiTask[]; next_cursor?: string | null } | ApiTask[]>(`/tasks/filter?${q}`);
        const page = Array.isArray(r) ? r : (r.results ?? []);
        out.push(...page);
        cursor = Array.isArray(r) ? '' : (r.next_cursor ?? '');
      } while (cursor && out.length < 500);
      // Keep ticked tasks visible until the next refresh, so a tick isn't lost under the finger.
      const ticked = this.tasks.filter((t) => t.done);
      this.tasks = [
        ...out.filter((t) => !ticked.some((x) => x.id === t.id)).map((t) => ({ id: t.id, content: t.content, due: t.due?.date ?? null, done: false })),
        ...ticked
      ];
      this.error = '';
    } catch (e) {
      this.error = (e as Error).message;
    }
  }

  start() {
    clearInterval(this.timer);
    if (!this.on) return;
    this.refresh();
    this.timer = setInterval(() => document.visibilityState === 'visible' && this.refresh(), 5 * 60_000);
  }

  save(token: string, filter: string) {
    this.saved = token.trim() ? { token: token.trim(), filter: filter.trim() || DEFAULT_FILTER } : null;
    if (this.saved) localStorage.setItem(KEY, JSON.stringify(this.saved));
    else localStorage.removeItem(KEY);
    this.tasks = [];
    this.error = '';
    this.start();
  }

  async toggle(t: TodoTask) {
    const done = !t.done;
    this.tasks = this.tasks.map((x) => (x.id === t.id ? { ...x, done } : x));
    try {
      await this.api(`/tasks/${t.id}/${done ? 'close' : 'reopen'}`, { method: 'POST' });
    } catch (e) {
      this.tasks = this.tasks.map((x) => (x.id === t.id ? { ...x, done: !done } : x));
      this.error = (e as Error).message;
    }
  }

  /** Changes a task's wording. Only the words change: the due date and project stay as they are. */
  async rename(t: TodoTask, content: string) {
    content = content.trim();
    if (!content || content === t.content) return;
    const old = t.content;
    this.tasks = this.tasks.map((x) => (x.id === t.id ? { ...x, content } : x));
    try {
      await this.api(`/tasks/${t.id}`, { method: 'POST', body: JSON.stringify({ content }) });
    } catch (e) {
      this.tasks = this.tasks.map((x) => (x.id === t.id ? { ...x, content: old } : x));
      this.error = (e as Error).message;
    }
  }

  async add(content: string) {
    content = content.trim();
    if (!content) return;
    const temp: TodoTask = { id: `tmp-${Date.now()}`, content, due: new Date().toISOString().slice(0, 10), done: false };
    this.tasks = [temp, ...this.tasks];
    try {
      // Due today, so it shows under the usual filter.
      const t = await this.api<ApiTask>('/tasks', { method: 'POST', body: JSON.stringify({ content, due_string: 'today' }) });
      this.tasks = this.tasks.map((x) => (x.id === temp.id ? { id: t.id, content: t.content, due: t.due?.date ?? temp.due, done: false } : x));
    } catch (e) {
      this.tasks = this.tasks.filter((x) => x.id !== temp.id);
      this.error = (e as Error).message;
    }
  }
}

function load(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export const todoist = new Todoist();
