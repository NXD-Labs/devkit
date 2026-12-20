import { computed, effect, Injectable, signal } from '@angular/core';
import Dexie, { Table } from 'dexie';
import { Language, Localized, localize, toolById } from './catalog';

export type Theme = 'dark' | 'light' | 'system';
export interface Preferences {
  language: Language;
  theme: Theme;
  fontSize: number;
  indent: 2 | 4 | 'tab';
  trackHistory: boolean;
  favorites: string[];
  catalogView: 'grid' | 'compact' | 'categories';
  advancedEditor: boolean;
  panelSplit: number;
  commandHistory: string[];
}
export interface Recent { id: string; opened: number; visits: number; }
const key = 'devkit.preferences.v1';
const defaults: Preferences = {
  language: 'es', theme: 'dark', fontSize: 14, indent: 2, trackHistory: true, favorites: [],
  catalogView: 'grid', advancedEditor: false, panelSplit: 50, commandHistory: [],
};

function validate(input: unknown): Preferences {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid preferences');
  const values = input as Partial<Preferences>;
  return {
    language: values.language === 'en' ? 'en' : 'es',
    theme: values.theme === 'light' || values.theme === 'system' ? values.theme : 'dark',
    fontSize: Number.isInteger(values.fontSize) && values.fontSize! >= 12 && values.fontSize! <= 24
      ? values.fontSize! : defaults.fontSize,
    indent: values.indent === 4 || values.indent === 'tab' ? values.indent : 2,
    trackHistory: values.trackHistory !== false,
    favorites: Array.isArray(values.favorites)
      ? [...new Set(values.favorites.filter(id => typeof id === 'string' && toolById(id)))]
      : [],
    catalogView: values.catalogView === 'compact' || values.catalogView === 'categories' ? values.catalogView : 'grid',
    advancedEditor: values.advancedEditor === true,
    panelSplit: typeof values.panelSplit === 'number' && values.panelSplit >= 28 && values.panelSplit <= 72 ? values.panelSplit : 50,
    commandHistory: Array.isArray(values.commandHistory) ? [...new Set(values.commandHistory.filter(id => typeof id === 'string' && toolById(id)))].slice(0, 12) : [],
  };
}

function readPreferences() {
  try { return validate(JSON.parse(localStorage.getItem(key) ?? '{}')); }
  catch { return defaults; }
}

class DevKitDatabase extends Dexie {
  recent!: Table<Recent, string>;
  constructor() {
    super('devkit');
    this.version(1).stores({ recent: 'id,opened' });
  }
}

@Injectable({ providedIn: 'root' })
export class AppState {
  private readonly database = new DevKitDatabase();
  private historyQueue = Promise.resolve();
  private readonly media = matchMedia('(prefers-color-scheme: dark)');
  private readonly systemDark = signal(this.media.matches);
  readonly prefs = signal(readPreferences());
  readonly language = computed(() => this.prefs().language);
  readonly theme = computed(() => {
    const theme = this.prefs().theme;
    return theme === 'system' ? (this.systemDark() ? 'dark' : 'light') : theme;
  });
  readonly recent = signal<Recent[]>([]);
  readonly storageError = signal(false);
  private transfer: { toolId: string; text: string } | null = null;

  constructor() {
    this.media.addEventListener('change', event => this.systemDark.set(event.matches));
    effect(() => {
      const prefs = this.prefs();
      document.documentElement.lang = prefs.language;
      document.documentElement.dataset['theme'] = this.theme();
      document.documentElement.style.setProperty('--editor-size', prefs.fontSize + 'px');
      try { localStorage.setItem(key, JSON.stringify(prefs)); }
      catch { this.storageError.set(true); }
    });
    this.queueHistory(() => this.loadHistory());
  }

  t(es: string, en: string) { return this.language() === 'es' ? es : en; }
  label(label: Localized) { return localize(this.language(), label); }

  update(change: Partial<Preferences>) {
    this.prefs.update(previous => validate({ ...previous, ...change }));
  }

  reset() { this.prefs.set({ ...defaults }); }
  importPreferences(text: string) { this.prefs.set(validate(JSON.parse(text))); }

  recordCommand(id: string) {
    if (!this.prefs().trackHistory) return;
    this.update({ commandHistory: [id, ...this.prefs().commandHistory.filter(value => value !== id)].slice(0,12) });
  }

  sendInput(toolId: string, text: string) { this.transfer = { toolId, text }; }
  consumeInput(toolId: string) {
    const value = this.transfer?.toolId === toolId ? this.transfer.text : undefined;
    this.transfer = null;
    return value;
  }

  toggleFavorite(id: string) {
    const favorites = this.prefs().favorites;
    this.update({ favorites: favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id] });
  }

  moveFavorite(from: number, to: number) {
    const favorites = [...this.prefs().favorites];
    if (!favorites[from] || !favorites[to] || from === to) return;
    const [item] = favorites.splice(from, 1);
    favorites.splice(to, 0, item);
    this.update({ favorites });
  }

  record(id: string) {
    if (!this.prefs().trackHistory) return;
    this.queueHistory(async () => {
      await this.database.transaction('rw', this.database.recent, async () => {
        const previous = await this.database.recent.get(id);
        await this.database.recent.put({ id, opened: Date.now(), visits: (previous?.visits ?? 0) + 1 });
      });
      await this.loadHistory();
    });
  }

  removeRecent(id?: string) {
    this.update({ commandHistory: id ? this.prefs().commandHistory.filter(value => value !== id) : [] });
    this.queueHistory(async () => {
      if (id) await this.database.recent.delete(id);
      else await this.database.recent.clear();
      await this.loadHistory();
    });
  }

  private queueHistory(task: () => Promise<void>) {
    this.historyQueue = this.historyQueue.then(task).catch(() => { this.storageError.set(true); });
  }

  private async loadHistory() {
    const entries = await this.database.recent.orderBy('opened').reverse().toArray();
    this.recent.set(entries.filter(entry => toolById(entry.id)));
  }
}
