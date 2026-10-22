<script setup lang="ts">
import { apiCode, apiId, apiMessage } from '~/utils/api'
import { mapComment, type CommentPage } from '~/utils/comments'

const props = defineProps<{ comicId: string }>()
const { t, date, number } = useLocale()
const { loggedIn } = useAccount()
const { openSheet } = useSheet()
const { context } = useComicPreview()
const api = useApi()
const pageSize = 20
const reload = ref(0)
const requestKey = computed(() => `comments-${context.value}-${props.comicId}-${reload.value}`)
const draft = useState('comic-comment-draft', () => ({ id: '', text: '' }))
if (draft.value.id !== props.comicId) draft.value = { id: props.comicId, text: '' }
const submitting = ref(false)
const message = ref('')
const submitError = ref(false)
let active = true
onBeforeUnmount(() => {
  active = false
})

async function loadPage(page: number) {
  const response = await api<CommentPage>('/api/comics/comment/list', { query: { comicsId: apiId(props.comicId), page, pageSize } })
  return { list: (response.data?.list || []).map(mapComment), total: response.data?.totality ?? response.totality ?? 0 }
}
const { data, status, error } = useAsyncData(requestKey, async () => {
  const key = requestKey.value
  return { key, ...await loadPage(1) }
}, { server: false })
const { items, total, hasMore, loadMore, pending: morePending, error: moreError } = useInfinitePages(
  () => requestKey.value, () => data.value, loadPage, pageSize,
)
const pending = computed(() => status.value === 'pending' || status.value === 'idle')
async function submit() {
  if (submitting.value || !draft.value.text.trim()) return
  if (!loggedIn.value) {
    openSheet('login')
    return
  }
  submitting.value = true
  message.value = ''
  submitError.value = false
  try {
    const response = await api<boolean>('/api/comics/comment/save', { method: 'POST', body: { comicsId: apiId(props.comicId), comment: draft.value.text.trim(), anonymity: 0 } })
    if (!response.data) throw new Error('Comment was not saved. Please try again.')
    if (!active) return
    draft.value.text = ''
    message.value = 'Comment posted.'
    reload.value++
  }
  catch (cause) {
    if (!active) return
    submitError.value = true
    message.value = apiMessage(cause)
    if (apiCode(cause) === -401) openSheet('login')
  }
  finally { submitting.value = false }
}
</script>

<template>
  <section class="comic-comments">
    <form
      v-if="loggedIn"
      class="sheet-form comment-composer"
      @submit.prevent="submit"
    >
      <label>{{ t('Write a comment') }}<textarea
        v-model="draft.text"
        rows="3"
        maxlength="10000"
        required
        :disabled="submitting"
        :placeholder="t('Share your thoughts about this comic…')"
      /></label>
      <button
        class="button primary"
        :disabled="submitting || !draft.text.trim()"
      >
        {{ t(submitting ? 'Posting…' : 'Post comment') }}
      </button>
    </form>
    <button
      v-else
      class="button outline comment-sign-in"
      @click="openSheet('login')"
    >
      <AppIcon
        name="MessageSquare"
        :size="16"
      />{{ t('Sign in to comment') }}
    </button>
    <p
      v-if="message"
      class="comment-message"
      :role="submitError ? 'alert' : 'status'"
    >
      {{ t(message) }}
    </p>
    <ApiState
      :pending="pending"
      :error="error"
      @retry="reload++"
    />
    <template v-if="!pending && !error">
      <p class="comment-count">
        {{ number(total) }} {{ t('Comments') }}
      </p>
      <div
        v-if="!items.length"
        class="empty-state"
      >
        <AppIcon
          name="MessageSquare"
          :size="28"
        />
        <h3>{{ t('No comments yet') }}</h3>
        <p>{{ t('Be the first to share your thoughts.') }}</p>
      </div>
      <article
        v-for="item in items"
        :key="item.id"
        class="comment-item"
      >
        <div
          class="comment-avatar"
          aria-hidden="true"
        >
          <img
            v-if="item.avatar"
            :src="item.avatar"
            alt=""
            loading="lazy"
            referrerpolicy="no-referrer"
          >
          <AppIcon
            v-else
            name="UserRound"
            :size="18"
          />
        </div>
        <div class="comment-copy">
          <div class="comment-meta">
            <strong>{{ item.anonymous ? t('Anonymous') : item.author || t('Reader') }}</strong>
            <time
              v-if="item.date"
              :datetime="item.date"
            >{{ date(item.date) }}</time>
          </div>
          <span
            v-if="item.score"
            class="comment-score"
          ><AppIcon
            name="Star"
            :size="12"
          />{{ item.score.toFixed(1) }}</span>
          <p
            v-if="item.text"
            class="comment-text"
          >
            {{ item.text }}
          </p>
        </div>
      </article>
      <ApiState
        inline
        :pending="morePending"
        :error="moreError"
        @retry="loadMore"
      />
      <button
        v-if="hasMore && !morePending && !moreError"
        class="button outline comment-more"
        @click="loadMore"
      >
        {{ t('Load more') }}
      </button>
    </template>
  </section>
</template>

<style scoped>
.comment-composer { margin-bottom: 20px; }
.comment-sign-in, .comment-more { width: 100%; }
.comment-count { margin: 20px 0 4px; color: var(--muted); font-size: 11px; }
.comment-item { display: flex; align-items: flex-start; gap: 10px; padding: 16px 0; border-bottom: 1px solid var(--line); }
.comment-avatar { display: grid; place-items: center; flex: 0 0 34px; height: 34px; border-radius: 50%; overflow: hidden; background: var(--raised); color: var(--muted); }
.comment-avatar img { width: 100%; height: 100%; object-fit: cover; }
.comment-copy { min-width: 0; flex: 1; }
.comment-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
.comment-meta strong { font-size: 12px; font-weight: 500; overflow-wrap: anywhere; }
.comment-meta time { font-size: 10px; color: var(--muted); }
.comment-text { margin: 6px 0 0; font-size: 12px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }
.comment-score { display: inline-flex; align-items: center; gap: 4px; margin-top: 5px; color: #e8b767; font-size: 10px; }
.comment-score svg { fill: currentColor; }
.comment-more { margin-top: 20px; }
.comment-message { margin-top: 12px; font-size: 12px; color: var(--muted); }
</style>
