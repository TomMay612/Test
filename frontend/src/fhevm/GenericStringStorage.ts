export interface GenericStringStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export class GenericStringInMemoryStorage implements GenericStringStorage {
  #map: Map<string, string> = new Map();
  async getItem(key: string): Promise<string | null> { return this.#map.get(key) ?? null; }
  async setItem(key: string, value: string): Promise<void> { this.#map.set(key, value); }
  async removeItem(key: string): Promise<void> { this.#map.delete(key); }
}


