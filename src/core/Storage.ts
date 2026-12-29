export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type StorageIssue = 'blocked' | 'quota' | 'read' | 'parse' | 'schema' | 'version' | 'write' | 'remove'
export const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** One setItem per transaction. Never clear a good value to make room for a candidate. */
export class SafeStorage {
  private readonly store?: Store
  private readonly protectedKeys = new Set<string>()
  private readonly reported = new Set<string>()
  private readonly quota = new Set<string>()
  get available() { return !!this.store }

  constructor(store?: Store, private readonly report?: (issue: StorageIssue, key: string) => void) {
    try { this.store = store ?? (typeof window !== 'undefined' ? window.localStorage : undefined) }
    catch { this.issue('blocked', 'localStorage') }
  }

  issue(issue: StorageIssue, key: string) {
    const id = key + '/' + issue
    if (this.reported.has(id)) return
    this.reported.add(id)
    this.report?.(issue, key)
  }

  protect(key: string, issue: StorageIssue) {
    this.protectedKeys.add(key)
    this.issue(issue, key)
  }

  read(key: string): unknown {
    if (!this.store) return undefined
    let raw: string | null
    try { raw = this.store.getItem(key) }
    catch {
      this.protect(key, 'read')
      return undefined
    }
    if (raw === null) return undefined
    try { return JSON.parse(raw) as unknown }
    catch {
      this.issue('parse', key)
      return null
    }
  }

  writable(key: string) { return this.available && !this.protectedKeys.has(key) }
  quotaExceeded(key: string) { return this.quota.has(key) }

  write(key: string, value: object) {
    if (!this.store || !this.writable(key)) return false
    this.quota.delete(key)
    try {
      const json = JSON.stringify(value)
      this.store.setItem(key, json)
      return true
    } catch (error) {
      const full = record(error) && error.name === 'QuotaExceededError'
      if (full) this.quota.add(key)
      this.issue(full ? 'quota' : 'write', key)
      return false
    }
  }

  remove(key: string) {
    if (!this.store || !this.writable(key)) return
    try { this.store.removeItem(key) }
    catch { this.issue('remove', key) }
  }
}
