// API contracts aligned with 前端接口文档.md (2026-10-12).
import type { GenreVO as Genre } from './readerApi'

export type ApiError = { code: number, message: string }
export type { GenreVO as Genre } from './readerApi'
export type { ComicVO as Comic } from './readerApi'
export type { ChapterVO as Chapter } from './readerApi'
export type { ComicVO as ComicDetail } from './readerApi'
export type { ChapterVO as ChapterDetail } from './readerApi'
export type { ComicPageVO as ComicPage } from './readerApi'
export type { ComicHomeModuleVO as HomeModule } from './readerApi'
export type { ComicsHomeVO as Home } from './readerApi'
export type { UserInfoVO as UserInfo } from './readerApi'
export type { UserLoginVO as LoginResult } from './readerApi'
export type { ChapterPurchaseVO as PurchaseQuote } from './readerApi'
export type { ChapterPurchaseVO as PurchaseResult } from './readerApi'
export type EmailStatus = { email?: string, status?: 0 | 1 }
export type { ActivitySigninReward as SigninReward } from './readerApi'
export type { SigninStateVO as SigninInfo } from './readerApi'
export type TouchRecord = { id?: number, app_id?: string | null, uuid?: string | null, parameter?: string | null, ip?: string | null, ua?: string | null, screen?: string | null, language?: string | null, timezone?: string | null, source?: string | null, cpu?: string | null, canvas?: string | null, webgl?: string | null, storage?: string | null, device?: string | null, ios_idfv?: string | null, android_id?: string | null, invite_code?: string | null, created_at?: string | null }
export type PayPalSetupToken = { id?: string, status?: string, links?: Array<{ href?: string, rel?: string, method?: string }> }
export type PaymentCreateVO = { url?: string | null, order_id?: string | null, pay_order_id?: string | null, plan_change_scheduled?: boolean | null, effective_date?: string | null, plan_change_status?: number | null }
export type PayOrderRecordVO = { id?: number | null, date?: string | null, orderId?: string | null, payName?: string | null, money?: number | null, type?: number | null, status?: number | null, isRenew?: number | null, remark?: string | null, subscriptionStatus?: number | null, lastRenewalTime?: string | null, coinId?: number | null, coin?: number | null, digitalHumanPointConfigId?: number | null, digitalHumanPoints?: number | null, memberId?: number | null, memberType?: number | null, member?: number | null, isRefund?: number | null, device?: string | null, createdAt?: string | null, updatedAt?: string | null }
export type SubscriptionCancelVO = { status?: string | null, cancelRequestId?: string | null, payName?: string | null, subscriptionId?: string | null, orderId?: string | null, memberDate?: string | null }
export type SubscriptionListVO = { logo?: string | null, name?: string | null, active?: Array<SubscriptionListItemVO> | null, inactive?: Array<SubscriptionListItemVO> | null }
export type SubscriptionListItemVO = { orderId?: string | null, memberId?: number | null, name?: string | null, description?: string | null, payName?: string | null, price?: number | null, currency?: string | null, periodMonths?: number | null, status?: number | null, autoRenew?: number | null, canCancel?: number | null, canRefund?: number | null, refundMethod?: number | null, cancellationMethod?: number | null, purchaseDate?: string | null, renewalDate?: string | null, expirationDate?: string | null }
export type SubscriptionPlanChangeListVO = { currentMemberId?: number | null, selectedMemberId?: number | null, changeScheduled?: number | null, changeStatus?: number | null, effectiveDate?: string | null, canChange?: number | null, plans?: Array<SubscriptionPlanChangeItemVO> | null }
export type SubscriptionPlanChangeItemVO = { memberId?: number | null, title?: string | null, priceText?: string | null, billingPriceText?: string | null, priceDescription?: string | null, amount?: number | null, currency?: string | null, periodWeeks?: number | null, periodMonths?: number | null, periodUnit?: string | null, current?: number | null, selected?: number | null, canSelect?: number | null, recommended?: number | null, sort?: number | null }
export type SubscriptionPriceVO = Omit<ConfigGoodsMember, 'currentCost' | 'originalCost'> & {
  week?: number | null
  currentCost?: number | string | null
  originalCost?: number | string | null
  firstPeriodCost?: number | string | null
  renewalCost?: number | string | null
  payName?: string | null
  currency?: string | null
  priceFinal?: boolean | null
  taxPending?: boolean | null
}
export type SubscriptionRefundRequestVO = { id?: number | null, requestNo?: string | null, orderId?: string | null, payName?: string | null, refundAmount?: number | null, reason?: string | null, refundMethod?: number | null, status?: number | null, reviewRemark?: string | null, errorMessage?: string | null, reviewedAt?: string | null, refundedAt?: string | null, createdAt?: string | null }
export type CommentUserVo = { id?: number | null, nickname?: string | null, profile?: string | null }
export type ConfigGoodsCoin = { device?: string | null, channelId?: string | null, disposable?: number | null, googleGoodsId?: string | null, id?: number | null, coin?: number | null, awardCoin?: number | null, originalCost?: number | null, currentCost?: number | null, appleGoodsId?: string | null, describe?: string | null, priceDescribe?: string | null, isHot?: number | null, sort?: number | null, status?: number | null, createdAt?: string | null, updatedAt?: string | null }
export type ConfigGoodsMember = { device?: string | null, channelId?: string | null, googleGoodsId?: string | null, id?: number | null, name?: string | null, type?: number | null, month?: number | null, originalCost?: number | null, currentCost?: number | null, appleGoodsId?: string | null, describe?: string | null, priceDescribe?: string | null, isHot?: number | null, sort?: number | null, status?: number | null, createdAt?: string | null, updatedAt?: string | null }
export type ConfigPayWay = { id?: number | null, channelId?: string | null, name?: string | null, device?: string | null, r18?: string | null, logo?: string | null, sort?: number | null, status?: number | null, createdAt?: string | null, updatedAt?: string | null }
export type UserCoinRecord = { id?: number | null, userId?: number | null, coin?: string | null, description?: string | null, balance?: string | null, comicsId?: number | null, comicsName?: string | null, dramaId?: number | null, dramaName?: string | null, recordInfo?: string | null, createdAt?: string | null, updatedAt?: string | null, source?: string | null, sourceType?: number | null }
export type ComicsComment = { id?: number | null, comicsId?: number | null, chapterId?: number | null, anonymity?: number | null, userId?: number | null, score?: number | null, comment?: string | null, image?: string | null, favour?: number | null, timestamp?: string | null, deleted?: number | null, createdAt?: string | null, updatedAt?: string | null, user?: unknown | null, comics_id?: number | null, user_id?: number | null, chapter_id?: number | null }
export type ComicsAttitude = { id?: number | null, comicsId?: number | null, chapterId?: number | null, userId?: number | null, attitude?: number | null, createdAt?: string | null, updatedAt?: string | null }
export type PayOrderRecordVOPage = { total?: number, pageSize?: number, pages?: number, page?: number, records?: Array<PayOrderRecordVO> }
export type UserCoinRecordPage = { total?: number, pageSize?: number, pages?: number, page?: number, records?: Array<UserCoinRecord> }
export type ComicsAttitudePage = { total?: number, pageSize?: number, pages?: number, page?: number, records?: Array<ComicsAttitude> }
export type AiCharacterVo = { id?: string | null, bizComicId?: number | null, name?: string | null, cover?: string | null, chatBackground?: string | null, description?: string | null, personality?: string | null, role?: string | null, backgroundStory?: string | null, interests?: string | null, accentColor?: string | null, greetingExamples?: string | null, traits?: string | null, status?: number | null }
export type AiVoiceVo = { id?: string | null, voiceCode?: string | null, name?: string | null, language?: string | null, accent?: string | null, gender?: string | null, tags?: Array<string> | null, previewUrl?: string | null, coverUrl?: string | null, defaultVoice?: boolean | null }
export type AiCommentConfigVo = { configId?: number | null, productId?: number | null, packageName?: string | null, appCode?: string | null, bizComicId?: number | null, commentEnabled?: number | null, entryType?: string | null, commentCount?: number | null, comments?: Array<AiCommentItemVo> | null }
export type AiCommentItemVo = { id?: number | null, userNickname?: string | null, userAvatar?: string | null, commentContent?: string | null, likeCount?: number | null, displayTime?: string | null, characterId?: string | null, characterName?: string | null, characterCover?: string | null, replyContent?: string | null, sortOrder?: number | null }
export type CharacterChatVo = { conversationId?: string | null, characterId?: string | null, bizComicId?: number | null, characterName?: string | null, characterCover?: string | null, chatBackground?: string | null, characterRole?: string | null, characterCreatedAt?: string | null, lastMessage?: string | null, lastMessageId?: string | null, lastMessageRole?: number | null, lastMessageContentType?: number | null, lastMessageAt?: string | null, hasChatHistory?: boolean | null, hasPurchasedPoints?: boolean | null }
export type InternalAuthVo = { appCode?: string | null, userId?: string | null, hasPurchasedPoints?: boolean | null }
export type InternalCoinBillingVo = { success?: boolean, code?: number, coins?: number, remainingCoins?: number, consumedCoins?: number, message?: string }
export type DailyRecommendVo = { comics?: unknown | null, recommendDate?: string | null }
export type WeekHotVo = { monday?: Array<Comics> | null, tuesday?: Array<Comics> | null, wednesday?: Array<Comics> | null, thursday?: Array<Comics> | null, friday?: Array<Comics> | null, saturday?: Array<Comics> | null, sunday?: Array<Comics> | null }
export type ComicRankingResponseVo = { comicsId?: number | null, title?: string | null, image?: string | null, totalMoney?: number | null, memberCount?: number | null, memberSumMoney?: number | null, coinCount?: number | null, coinSumMoney?: number | null, coinCountSum?: number | null, readCount?: number | null, collectCount?: number | null, commentCount?: number | null, shareCount?: number | null, readConversion?: number | null, subscribeConversion?: number | null, coinConversion?: number | null }
export type CountScoreVo = { averageScore?: number | null, fiveScorePercent?: number | null, fourScorePercent?: number | null, threeScorePercent?: number | null, twoScorePercent?: number | null, oneScorePercent?: number | null }
export type Comics = { id?: number | null, comicsLanguage?: string | null, cartoonCountry?: string | null, href?: string | null, title?: string | null, status?: string | null, author?: string | null, description?: string | null, image?: string | null, banner?: string | null, latestChapter?: string | null, updatedDate?: string | null, score?: number | null, platform?: number | null, r18?: number | null, viewTimes?: number | null, collectTimes?: number | null, portrait?: string | null, state?: number | null, isShelf?: number | null, remark?: string | null, createdAt?: string | null, updatedAt?: string | null, isCollect?: boolean | null, genres?: Array<Genre> | null, is_collect?: boolean | null, view_times?: number | null, collect_times?: number | null }
export type ComicsScore = { id?: number | null, comicsId?: number | null, chapterId?: number | null, userId?: number | null, score?: number | null, createdAt?: string | null, updatedAt?: string | null }
export type ComicsViewLog = { id?: number | null, userId?: number | null, comicsId?: number | null, productName?: string | null, viewDuration?: number | null, ip?: string | null, userAgent?: string | null, createdAt?: string | null, updatedAt?: string | null }
export type UserBehaviorRecord = { id?: number | null, userId?: number | null, date?: string | null, eventName?: string | null, page?: string | null, channelId?: string | null, comicsId?: number | null, behaviorType?: number | null, source?: string | null, createdAt?: string | null, updatedAt?: string | null }
export type DigitalHumanPointConfig = { id?: number | null, points?: number | null, awardPoints?: number | null, originalCost?: number | null, currentCost?: number | null, currency?: string | null, currencyRatio?: number | null, appleGoodsId?: string | null, googleGoodsId?: string | null, describe?: string | null, priceDescribe?: string | null, isHot?: number | null, sort?: number | null, status?: number | null, device?: string | null, channelId?: string | null, createdAt?: string | null, updatedAt?: string | null }
export type AppCoinGoods = { id?: number, coin?: number, award_coin?: number, original_cost?: string, price_id?: number, describe?: string, order?: number, cost?: string, google_goods_id?: string, apple_goods_id?: string, uuid?: string, price_describe?: string, is_hot?: 0 | 1 }
export type AppMemberGoods = { id?: number, title?: string, month?: number, original_cost?: string, price_id?: number, describe?: string, order?: number, cost?: string, google_goods_id?: string, apple_goods_id?: string, uuid?: string, price_describe?: string, is_hot?: 0 | 1, type?: number }

export type { SigninInitVO as SigninInit, SigninResultVO as SigninResult } from './readerApi'
