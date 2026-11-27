import type { Comic } from '~/types/comic'
import { createComicPreview, selectComicPreview, type ComicPreview } from '~/utils/comicPreview'

export function useComicPreview() {
  const catalog = useCatalogContext()
  const revision = useState('account-revision', () => 0)
  const context = computed(() => JSON.stringify([catalog.value, revision.value]))
  const preview = useState<ComicPreview | null>('comic-navigation-preview', () => null)
  return {
    context,
    remember: (comic: Comic) => { preview.value = createComicPreview(comic, context.value) },
    find: (id: string) => selectComicPreview(preview.value, id, context.value),
  }
}
