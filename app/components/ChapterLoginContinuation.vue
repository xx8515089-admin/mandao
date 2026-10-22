<script setup lang="ts">
const props = defineProps<{ comicId: string, position: number }>()
const emit = defineEmits<{ signedOut: [] }>()
const { loggedIn } = useAccount()
const { data: comic, ensure } = useReaderComic(props.comicId)
const { openChapter, openingChapter, chapterNavigationError } = useChapterNavigation(() => comic.value, ensure, true)
async function resume() {
  await openChapter(props.position)
  if (!loggedIn.value) emit('signedOut')
}
onMounted(resume)
</script>

<template>
  <div class="chapter-login-continuation">
    <ApiState
      :pending="openingChapter"
      :error="chapterNavigationError"
      @retry="resume"
    />
  </div>
</template>

<style scoped>
.chapter-login-continuation { min-height: 160px; }
</style>
