import { describe, expect, it } from 'vitest';
import type { KeyValueStorage } from './bookmarks.js';
import { SettingsStorageError } from './errors.js';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  SettingsStore,
} from './settings.js';

class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('SettingsStore', () => {
  it('defaults scale comparisons to on', () => {
    const store = new SettingsStore(new MemoryStorage());
    expect(store.load()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.scaleComparisons).toBe(true);
  });

  it('persists and reloads settings', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    expect(store.save({ scaleComparisons: false })).toEqual({
      scaleComparisons: false,
    });
    expect(new SettingsStore(storage).load()).toEqual({
      scaleComparisons: false,
    });
    expect(storage.getItem(SETTINGS_STORAGE_KEY)).toContain('false');
  });

  it('rejects malformed stored JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem(SETTINGS_STORAGE_KEY, '{not json');
    expect(() => new SettingsStore(storage).load()).toThrow(
      SettingsStorageError,
    );
  });

  it('rejects a non-boolean stored value', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ scaleComparisons: 'yes' }),
    );
    expect(() => new SettingsStore(storage).load()).toThrow(
      SettingsStorageError,
    );
  });
});
