export interface FavoriteState {
  ids: string[]
  pending: string[]
  overrides: Record<string, boolean>
  version: number
}

export function createFavoriteState(): FavoriteState {
  return { ids: [], pending: [], overrides: {}, version: 0 }
}

function setFavorite(state: FavoriteState, id: string, collected: boolean) {
  state.ids = collected ? [...new Set([...state.ids, id])] : state.ids.filter(value => value !== id)
}

export function hydrateFavorite(state: FavoriteState, id: string, collected: boolean) {
  // A response started before a click must not overwrite the user's newer choice.
  if (!Object.hasOwn(state.overrides, id)) setFavorite(state, id, collected)
}

export async function mutateFavorite(
  state: FavoriteState,
  id: string,
  request: (removing: boolean) => Promise<unknown>,
  isCurrent: () => boolean,
) {
  if (state.pending.includes(id)) return
  const removing = state.ids.includes(id)
  const previousOverride = state.overrides[id]
  state.pending = [...state.pending, id]
  state.overrides[id] = !removing
  setFavorite(state, id, !removing)
  try {
    await request(removing)
  }
  catch (error) {
    if (isCurrent()) {
      setFavorite(state, id, removing)
      if (previousOverride === undefined) state.overrides = Object.fromEntries(Object.entries(state.overrides).filter(([key]) => key !== id))
      else state.overrides[id] = previousOverride
    }
    throw error
  }
  finally {
    state.pending = state.pending.filter(value => value !== id)
    // Refresh a mounted collection list only after the write has settled.
    if (isCurrent()) state.version++
  }
}

/** One delete request for a selection; rollback only this batch on failure. */
export async function removeFavorites(
  state: FavoriteState,
  ids: string[],
  request: (ids: string[]) => Promise<unknown>,
  isCurrent: () => boolean,
) {
  const selected = [...new Set(ids)].filter(id => state.ids.includes(id) && !state.pending.includes(id))
  if (!selected.length) return
  const previous = selected.map(id => ({ id, override: state.overrides[id] }))
  state.pending = [...state.pending, ...selected]
  for (const id of selected) {
    state.overrides[id] = false
    setFavorite(state, id, false)
  }
  try {
    await request(selected)
  }
  catch (error) {
    if (isCurrent()) {
      for (const { id, override } of previous) {
        setFavorite(state, id, true)
        if (override === undefined) state.overrides = Object.fromEntries(Object.entries(state.overrides).filter(([key]) => key !== id))
        else state.overrides[id] = override
      }
    }
    throw error
  }
  finally {
    state.pending = state.pending.filter(id => !selected.includes(id))
    if (isCurrent()) state.version++
  }
}
