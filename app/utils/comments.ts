import type { ComicsComment, CommentUserVo } from '../types/backend.ts'
import { ApiError } from './api.ts'
import { safeImage } from './backendMapping.ts'

export type CommentResponse = Omit<ComicsComment, 'user'> & { user?: CommentUserVo | null }
export interface CommentPage { list?: CommentResponse[] | null, totality?: number | null }

export function mapComment(value: CommentResponse) {
  if (value.id == null) throw new ApiError('Invalid service response.')
  const anonymous = value.anonymity === 1
  return {
    id: String(value.id),
    anonymous,
    author: anonymous ? '' : value.user?.nickname?.trim() || '',
    avatar: anonymous ? undefined : safeImage(value.user?.profile),
    text: value.comment || '',
    date: value.createdAt || '',
    score: value.score != null && value.score >= 1 && value.score <= 5 ? value.score : undefined,
  }
}
