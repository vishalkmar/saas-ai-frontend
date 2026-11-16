import '@testing-library/jest-dom/vitest';

/*
 * Node 22+ ships an experimental global `localStorage` that, without
 * `--localstorage-file`, is unusable — and it shadows jsdom's working one, so
 * `window.localStorage.clear()` throws. Components that remember a choice
 * (the docs language, Phase 33) need a real Storage, so give every test file
 * an in-memory one.
 */
class MemoryStorage {
  #items = new Map();

  get length() {
    return this.#items.size;
  }

  key(index) {
    return [...this.#items.keys()][index] ?? null;
  }

  getItem(key) {
    return this.#items.has(String(key)) ? this.#items.get(String(key)) : null;
  }

  setItem(key, value) {
    this.#items.set(String(key), String(value));
  }

  removeItem(key) {
    this.#items.delete(String(key));
  }

  clear() {
    this.#items.clear();
  }
}

for (const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(globalThis, name, { value: new MemoryStorage(), configurable: true, writable: true });
}
