export const attributionKeys = ['channelId', 'fbclid', 'facebookPixelCode'] as const
type AttributionKey = typeof attributionKeys[number]
export type Attribution = Record<AttributionKey, string | null>

export function entryValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function readAttribution(params: URLSearchParams): Attribution {
  return {
    channelId: entryValue(params.get('channelId')),
    fbclid: entryValue(params.get('fbclid')),
    facebookPixelCode: entryValue(params.get('facebookPixelCode')),
  }
}

export function entryMode(value: string | null, firstChannel: boolean, saved: boolean) {
  if (value === '0' || value === '1') return value === '1'
  return firstChannel || saved
}

export function loginFields(values: Attribution) {
  return { channelId: values.channelId, click_id: values.fbclid, pixel_id: values.facebookPixelCode }
}
