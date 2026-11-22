// MSW handlers, seed scenarios and provider simulators live here.
// Storage and auth in this package are deliberately crude and are NOT a reference
// for the real backend. See docs/architecture.md section 10.

/** Storage used by mock handlers: IndexedDB in the browser, in-memory under Node. */
export interface MockStore {
  get<T>(collection: string, id: string): Promise<T | undefined>
  list<T>(collection: string): Promise<T[]>
  put<T>(collection: string, id: string, value: T): Promise<void>
  delete(collection: string, id: string): Promise<void>
}

export function createMemoryStore(): MockStore {
  const data = new Map<string, Map<string, unknown>>()
  const bucket = (collection: string) => {
    let b = data.get(collection)
    if (!b) data.set(collection, (b = new Map()))
    return b
  }
  return {
    get: async <T>(c: string, id: string) => bucket(c).get(id) as T | undefined,
    list: async <T>(c: string) => [...bucket(c).values()] as T[],
    put: async (c, id, value) => void bucket(c).set(id, value),
    delete: async (c, id) => void bucket(c).delete(id),
  }
}
