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
  canSeeAll: boolean
  layout: HomeLayout
  source: HomeSource
  comics: Comic[]
}

export interface HomeGroup {
  id: string
  title: string
  modules: HomeModule[]
}

export interface HomeFeed {
  groups: HomeGroup[]
  community: Comic[]
  notice: string
}

export interface HomePageSnapshot {
  context: string
  home?: HomeFeed
  ranking?: Comic[]
  week?: HomeWeekDay[]
}
