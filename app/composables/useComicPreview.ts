import type { Comic } from '~/types/comic'
import { createComicPreview, selectComicPreview, type ComicPreview } from '~/utils/comicPreview'

export function useComicPreview() {
  const config = useRuntimeConfig()
  const { locale } = useLocale()
  const revision = useState('account-revision', () => 0)
  const context = computed(() => JSON.stringify([config.public.apiBase, config.public.useMock, locale.value, revision.value]))
  const preview = useState<ComicPreview | null>('comic-navigation-preview', () => null)
  return {
    context,
    remember: (comic: Comic) => { preview.value = createComicPreview(comic, context.value) },
    find: (id: string) => selectComicPreview(preview.value, id, context.value),
  }
}
