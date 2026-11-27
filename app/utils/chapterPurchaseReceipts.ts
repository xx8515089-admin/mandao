import type { ChapterPurchaseReceiptStore } from './chapterPurchaseCoordinator'

const storeName = 'receipts'

export function chapterPurchaseReceipts(database: IDBFactory, readLegacy: (key: string) => string | null): ChapterPurchaseReceiptStore {
  async function write<T>(run: (transaction: IDBTransaction, store: IDBObjectStore, result: (value: T) => void) => void): Promise<T> {
    const connection = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = database.open('mando-chapter-purchases', 1)
      let blocked = false
      request.onupgradeneeded = () => {
        request.result.createObjectStore(storeName)
      }
      request.onblocked = () => {
        blocked = true
        reject(new Error('Chapter purchase storage is blocked.'))
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        if (blocked) request.result.close()
        else resolve(request.result)
      }
    })
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = connection.transaction(storeName, 'readwrite', { durability: 'strict' })
        let value: T
        transaction.oncomplete = () => resolve(value)
        transaction.onabort = () => reject(transaction.error ?? new Error('Chapter purchase receipt was not saved.'))
        run(transaction, transaction.objectStore(storeName), (result) => {
          value = result
        })
      })
    }
    finally { connection.close() }
  }
  return {
    reserve: (key, pending) => write<string | null>((transaction, store, result) => {
      const request = store.get(key)
      request.onsuccess = () => {
        try {
          const previous: unknown = request.result ?? readLegacy(key)
          if (previous !== null && typeof previous !== 'string') throw new Error('Invalid chapter purchase receipt.')
          if (previous === null) store.add(pending, key)
          result(previous)
        }
        catch { transaction.abort() }
      }
    }),
    setItem: (key, value) => write<undefined>((_, store, result) => {
      store.put(value, key)
      result(undefined)
    }),
    removeItem: key => write<undefined>((_, store, result) => {
      store.delete(key)
      result(undefined)
    }),
  }
}
