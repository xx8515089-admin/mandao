import { createHomeCollectionSnapshot, selectHomeCollection, type HomeCollection, type HomeCollectionSnapshot } from '~/utils/homeCollection'

export function useHomeCollection() {
  const context = useCatalogContext()
  const snapshot = useState<HomeCollectionSnapshot | null>('home-collection-navigation', () => null)
  return {
    remember: (collection: HomeCollection) => { snapshot.value = createHomeCollectionSnapshot(collection, context.value) },
    find: (id: string) => selectHomeCollection(snapshot.value, id, context.value),
  }
}
