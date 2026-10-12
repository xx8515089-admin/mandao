<script setup lang="ts">
import type { AiCharacterVo } from '~/types/backend'
import { useComicRepository } from '~/services/comics'

const { t, locale } = useLocale()
const route = useRoute()
const repo = useComicRepository()
const api = useApi()
const comicsId = ref(typeof route.query.comic === 'string' && /^\d+$/.test(route.query.comic) ? route.query.comic : '')
const { data: comics, error: comicError, refresh: refreshComics } = await useAsyncData('character-comics', () => repo.list(), { watch: [locale] })
const { data: characters, error, status, refresh } = await useAsyncData('account-characters', async () => comicsId.value ? (await api<AiCharacterVo[]>('/aiChat/characters/list', { query: { bizComicId: comicsId.value } })).data : [], { watch: [comicsId, locale] })
</script>

<template>
  <section>
    <ApiState
      :error="comicError"
      @retry="refreshComics()"
    />
    <label class="sheet-form">{{ t('Choose a comic') }}<select v-model="comicsId"><option value="">{{ t('Choose a comic') }}</option><option
      v-for="comic in comics"
      :key="comic.id"
      :value="comic.id"
    >{{ comic.title }}</option></select></label>
    <ApiState
      :error="error"
      :pending="status === 'pending'"
      @retry="refresh()"
    />
    <p v-if="comicsId && !error && status === 'success' && !characters?.length">
      {{ t('No characters available for this comic.') }}
    </p>
    <div class="character-grid">
      <article
        v-for="character in characters"
        :key="character.id!"
        class="character-card"
      >
        <ComicArt
          :cover="-1"
          :url="character.cover || undefined"
          :title="character.name || ''"
        /><div>
          <h2>{{ character.name }}</h2><p>{{ character.description }}</p><button
            class="button outline"
            disabled
          >
            {{ t('Chat coming soon') }}
          </button>
        </div>
      </article>
    </div>
  </section>
</template>
