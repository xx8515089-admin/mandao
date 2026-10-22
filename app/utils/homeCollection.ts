import type { Comic } from '../types/comic.ts'
import type { HomeSource } from '../types/home.ts'

export interface HomeCollection {
  id: string
  title: string
  groupId?: string
  source: HomeSource
  comics: Comic[]
}

export interface HomeCollectionSnapshot {
  context: string
  collection: HomeCollection
}

export function homeCollectionPath(id: string): string {
  return `/more/${encodeURIComponent(id)}`
}

export function createHomeCollectionSnapshot(collection: HomeCollection, context: string): HomeCollectionSnapshot {
  return { context, collection: { ...collection, comics: [...collection.comics] } }
}

export function selectHomeCollection(snapshot: HomeCollectionSnapshot | null, id: string, context: string) {
  return snapshot?.context === context && snapshot.collection.id === id ? snapshot.collection : undefined
}
