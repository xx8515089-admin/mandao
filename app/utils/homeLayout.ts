import type { Comic as ApiComic, Home } from '../types/backend.ts'
import type { HomeGroup, HomeLayout, HomeModule, HomeSource, HomeWeekDay, WeekDay } from '../types/home.ts'
import { mapComic } from './backendMapping.ts'

// Frontend presentation mapping. Keep layout decisions here, not in API handlers.
// The title-less style 1 rule takes precedence over this default mapping.
export const HOME_STYLE_LAYOUTS: Readonly<Record<number, HomeLayout>> = Object.freeze({
  1: 'rail',
  2: 'grid',
  3: 'ranked',
  4: 'list',
  5: 'wide',
  6: 'weekly',
})

// These styles keep the configured position/title but load their own API data.
export const HOME_STYLE_SOURCES: Readonly<Record<number, HomeSource>> = Object.freeze({
  3: 'rank',
  6: 'week',
})

export const WEEK_DAYS: readonly WeekDay[] = [1, 2, 3, 4, 5, 6, 7]
export const WEEK_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

export function mapHomeWeek(data: Record<string, ApiComic[]> | null | undefined): HomeWeekDay[] {
  // The live API uses English weekday keys. Numeric keys remain compatible.
  // Never flatten or deduplicate comics across different days.
  return WEEK_DAYS.map(day => ({ day, comics: (data?.[WEEK_KEYS[day - 1]!] ?? data?.[String(day)] ?? []).map(mapComic) }))
}

export function resolveHomeSource(style: unknown): HomeSource {
  const value = normalizeHomeStyle(style)
  return value === null ? 'init' : HOME_STYLE_SOURCES[value] || 'init'
}

export function normalizeHomeStyle(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value.trim()))) return null
  const style = Number(value)
  return Number.isSafeInteger(style) && style > 0 ? style : null
}

export function resolveHomeLayout(style: unknown, title: unknown): HomeLayout {
  const value = normalizeHomeStyle(style)
  const hasTitle = typeof title === 'string' && title.trim().length > 0
  if (value === 1 && !hasTitle) return 'hero'
  return value === null ? 'rail' : HOME_STYLE_LAYOUTS[value] || 'rail'
}

export function mapHomeModules(groups: Home['init']): HomeModule[] {
  return (groups || []).flatMap((group, gi) => (group.module || []).map((module, mi) => ({
    id: `${group.id ?? gi}-${module.id ?? mi}`,
    style: normalizeHomeStyle(module.style),
    title: module.title?.trim() || '',
    groupTitle: group.title?.trim() || '',
    canSeeAll: module.more === 1,
    // Resolve from the module title before considering the group's display title.
    layout: resolveHomeLayout(module.style, module.title),
    source: resolveHomeSource(module.style),
    comics: resolveHomeSource(module.style) === 'init' ? (module.comics || []).map(mapComic) : [],
  })))
}

export function mapHomeGroups(groups: Home['init']): HomeGroup[] {
  return (groups || []).map((group, index) => ({
    id: String(group.id ?? `group-${index}`),
    title: group.title?.trim() || 'Discover',
    modules: mapHomeModules([{ ...group, id: group.id ?? index }]),
  }))
}

export function selectHomeGroup(groups: HomeGroup[], id: unknown): HomeGroup | undefined {
  return groups.find(group => group.id === id) || groups[0]
}

export function orderHomeModules(modules: HomeModule[]): HomeModule[] {
  const visible = modules.filter(module => module.source !== 'init' || module.comics.length > 0)
  // Keep backend order within each block, and never use unrelated modules as slides.
  return [...visible.filter(module => module.layout === 'hero'), ...visible.filter(module => module.layout !== 'hero')]
}
