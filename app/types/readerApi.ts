// Reader response models from 前端接口文档.md, 2026-10-12.
// Requests use camelCase; the comic VO deliberately retains documented snake_case fields.

export interface GenreVO {
  id?: number | null
  genre?: string | null
  recommend?: number | null
  cover?: string | null
}

export interface ComicVO {
  genres?: Array<GenreVO> | null
  chapters?: Array<ChapterVO> | null
  portrait?: Array<string> | null
  id?: number | null
  title?: string | null
  author?: string | null
  description?: string | null
  image?: string | null
  banner?: string | null
  latestChapter?: number | null
  updatedDate?: string | null
  score?: number | null
  view_times?: number | null
  collect_times?: number | null
  state?: number | null
  r_18?: number | null
  comics_language?: string | null
  is_shelf?: number | null
  is_collect?: number | null
  href?: string | null
  cartoon_country?: string | null
  status?: string | null
  platform?: number | null
  remark?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface ChapterVO {
  id?: number | null
  comics_id?: number | null
  image?: string | null
  title?: string | null
  number?: number | null
  date?: string | null
  is_login?: number | null
  need_pay?: number | null
  coin?: number | null
  is_pay?: number | null
  is_vip?: number | null
  user_buy?: number | null
  pages?: string | null
  comics?: ComicVO | null
  comment?: Array<ChapterCommentVO> | null
  comment_attitude?: number | null
}

export interface ChapterCommentVO {
  id?: number | null
  content?: string | null
  attitude?: number | null
  chapter_id?: number | null
}

export interface ComicPageVO {
  list?: Array<ComicVO> | null
  totality?: number | null
}

export interface ComicHomeModuleVO {
  id?: number | null
  template_id?: number | null
  order?: number | null
  type?: number | null
  title?: string | null
  subtitle?: string | null
  style?: number | string | null
  more?: number | null
  advertising?: unknown | null
  channelIds?: string | null
  free_ratio?: number | null
  img_size?: number | null
  created_at?: string | null
  updated_at?: string | null
  comics?: Array<ComicVO> | null
}

export interface ComicHomeGroupVO {
  id?: number | null
  title?: string | null
  module?: Array<ComicHomeModuleVO> | null
}

export interface ComicCommunityVO {
  comics_id?: number | null
  preview?: unknown | null
  order?: number | null
  genre?: Array<GenreVO> | null
  chapters?: ChapterPointerVO | null
  portrait?: Array<string> | null
  id?: number | null
  title?: string | null
  author?: string | null
  description?: string | null
  image?: string | null
  banner?: string | null
  latestChapter?: number | null
  updatedDate?: string | null
  score?: number | null
  view_times?: number | null
  collect_times?: number | null
  state?: number | null
  r_18?: number | null
  comics_language?: string | null
  is_shelf?: number | null
  is_collect?: number | null
  href?: string | null
  cartoon_country?: string | null
  status?: string | null
  platform?: number | null
  remark?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface ChapterPointerVO {
  id?: number | null
  comics_id?: number | null
}

export interface ComicMobileVO {
  id?: number | null
  app_id?: string | null
  app_token?: string | null
  status?: number | null
  channel_id?: string | null
  deep_link?: string | null
  is_web?: number | null
  score_pop_chapter?: number | null
  payment_page_type?: boolean | null
  app_version?: string | null
  apple_id?: string | null
}

export interface ComicsHomeVO {
  init?: Array<ComicHomeGroupVO> | null
  genre?: Array<GenreVO> | null
  community?: Array<ComicCommunityVO> | null
  comics_count?: number | null
  mobile?: ComicMobileVO | null
}

export interface UserInfoVO {
  id?: number | null
  type?: string | null
  accountId?: string | null
  nickname?: string | null
  email?: string | null
  verifyEmail?: string | null
  bindEmail?: string | null
  googleAccount?: string | null
  appleAccount?: string | null
  facebookAccount?: string | null
  balance?: number | null
  profile?: string | null
  member?: number | null
  memberType?: number | null
  memberDate?: string | null
  disposableBuy?: number | null
  channelId?: string | null
  userDiscounts?: number | null
  coinsDiscount?: number | null
  discountStyle?: number | null
  discountTime?: number | null
  dsLink?: string | null
  memberPopUp?: number | null
}

export interface UserLoginVO {
  authorization?: string | null
  info?: UserInfoVO | null
}

export interface ChapterPurchaseVO {
  balance?: number | null
  consume_icon_amount?: number | null
  chapter_count?: number | null
  discount?: number | null
}

export interface ActivitySigninReward {
  continuousSignin?: number | null
  award?: number | null
  type?: number | null
}

export interface SigninStateVO {
  todaySignin?: boolean | null
  continuousSignin?: number | null
}

export interface SigninInitVO {
  rewards?: Array<ActivitySigninReward> | null
  signinInfo?: SigninStateVO | null
}

export interface SigninResultVO {
  continuousSignin?: number | null
  type?: number | null
  award?: number | null
}
