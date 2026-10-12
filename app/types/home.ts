import type { Comic } from './comic'

export type HomeLayout = 'hero' | 'rail' | 'grid' | 'ranked' | 'list' | 'wide' | 'weekly'
export type HomeSource = 'init' | 'rank' | 'week'
export type WeekDay = 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface HomeWeekDay {
  day: WeekDay
  comics: Comic[]
}

export interface HomeModule {
  id: string
  style: number | null
  title: string
  groupTitle: string
  layout: HomeLayout
  source: HomeSource
  comics: Comic[]
}

export interface HomeFeed {
  modules: HomeModule[]
  community: Comic[]
  notice: string
}
