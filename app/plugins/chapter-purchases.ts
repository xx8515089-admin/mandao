import { createChapterPurchaseCoordinator } from '~/utils/chapterPurchaseCoordinator'
import type { Chapter } from '~/types/comic'

// Per Nuxt app/request; never share user purchase state across SSR requests.
export default defineNuxtPlugin(() => ({ provide: { chapterPurchases: createChapterPurchaseCoordinator<Chapter>() } }))
