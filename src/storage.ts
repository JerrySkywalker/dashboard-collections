import type { DashboardDocument, DashboardStore } from './contracts.js'
import { parseDashboard } from './core.js'

export class RevisionConflict extends Error {
  readonly status = 409
  constructor(readonly expectedRevision: number, readonly actualRevision: number) {
    super(`Expected dashboard revision ${expectedRevision} but found ${actualRevision}`)
    this.name = 'RevisionConflict'
  }
}

export interface StorageAdapter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export class StorageDashboardStore implements DashboardStore {
  constructor(private readonly storage: StorageAdapter, private readonly namespace: string) {}

  async load(id: string, signal?: AbortSignal): Promise<DashboardDocument | undefined> {
    signal?.throwIfAborted()
    const data = this.storage.getItem(this.key(id))
    return data === null ? undefined : parseDashboard(data)
  }

  async save(document: DashboardDocument, expectedRevision: number, signal?: AbortSignal): Promise<DashboardDocument> {
    signal?.throwIfAborted()
    const candidate = parseDashboard(document)
    const key = this.key(candidate.id)
    const existing = this.storage.getItem(key)
    const actualRevision = existing === null ? 0 : parseDashboard(existing).revision
    if (expectedRevision !== actualRevision || candidate.revision !== expectedRevision) {
      throw new RevisionConflict(expectedRevision, actualRevision)
    }
    const saved = parseDashboard({ ...candidate, revision: actualRevision + 1 })
    this.storage.setItem(key, JSON.stringify(saved))
    return saved
  }

  private key(id: string) { return `dc.dashboard:${encodeURIComponent(this.namespace)}:${encodeURIComponent(id)}` }
}
