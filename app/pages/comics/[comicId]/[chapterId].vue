<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { contentError } from '~/utils/contentError'

// Incoming campaign links carry a backend chapter ID. The reader route uses
// a one-based position in the comic's directory.
definePageMeta({
  middleware: async (to) => {
    const id = String(to.params.comicId)
    const repo = useComicRepository()
    const comic = await repo.get(id).catch((error: unknown) => {
      throw createError(contentError(error, 'this comic'))
    })
    const index = comic.chapterList?.findIndex(chapter => chapter.id === to.params.chapterId) ?? -1
    if (index < 0) throw createError(contentError({ statusCode: 404 }, 'this chapter'))
    return navigateTo({ path: `/read/${encodeURIComponent(id)}/${index + 1}`, query: to.query, hash: to.hash }, { replace: true })
  },
})
</script>

<template>
  <ApiState pending />
</template>
