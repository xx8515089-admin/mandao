import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { setImmediate as settle } from 'node:timers/promises'
import { parse, compileScript } from 'vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import * as pricing from '../app/utils/purchase.ts'
import * as apiHelpers from '../app/utils/api.ts'
import * as continuation from '../app/utils/paymentContinuation.ts'
import { checkoutRequests, checkoutTabKey, pendingOrderKey, planChangeKey, type ActiveCheckouts, type CheckoutAttempt } from '../app/utils/checkoutAttempt.ts'
import type { PaymentCreateVO, SubscriptionListVO, SubscriptionPlanChangeListVO } from '../app/types/backend.ts'

// Execute the real setup and event handlers with Vue reactivity and local API fixtures.
// No browser, external API, provider SDK or payment credentials are used.
const filename = 'PurchasePanel.vue'
const { descriptor } = parse(readFileSync(new URL('../app/components/PurchasePanel.vue', import.meta.url), 'utf8'), { filename })
const compiled = ts.transpileModule(compileScript(descriptor, { id: 'payment-panel-test' }).content, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
type Panel = {
  goods: vue.ComputedRef<Array<pricing.PurchaseGoods & { charge?: string | number, badge: string, description?: string | null, pricing: ReturnType<typeof pricing.purchasePricing> }>>
  discountClaimed: vue.ComputedRef<boolean>
  selected: vue.Ref<number>
  payName: vue.Ref<string>
  message: vue.Ref<string>
  ready: vue.ComputedRef<boolean>
  quoteLoading: vue.ComputedRef<boolean>
  plansLoading: vue.ComputedRef<boolean>
  clearRejectedOffer: () => void
  checkout: () => Promise<void>
  refresh: () => Promise<void>
}

function fixture(product: Partial<pricing.CatalogProduct> = { week: 1 }, otherProducts: pricing.CatalogProduct[] = []) {
  const user = vue.ref({ id: 91 })
  const revision = vue.ref(0)
  const locale = vue.ref('en')
  const kind = vue.ref<'member' | 'coin'>('member')
  const storage = new Map<string, string>()
  const sessionStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value) },
    removeItem: (key: string) => { storage.delete(key) },
  }
  const active: ActiveCheckouts = {}
  const requests = checkoutRequests(active, sessionStorage)
  const state = new Map<string, vue.Ref>()
  const redirects: string[] = []
  let closeProviderWindow = () => {}
  const calls: Array<{ path: string, options: { query?: Record<string, unknown>, body?: Record<string, unknown> } }> = []
  let createOrder = async (): Promise<PaymentCreateVO> => ({ order_id: 'order-1', url: 'https://checkout.example.test/1' })
  let stripePrice = '9.990'
  let subscriptions: SubscriptionListVO = { active: [], inactive: [] }
  let changes: SubscriptionPlanChangeListVO = {}
  let serial = 0
  const cache = new Map<string, { data: vue.Ref<unknown>, error: vue.Ref<unknown>, status: vue.Ref<string>, refresh: () => Promise<void> }>()
  function useAsyncData(key: vue.ComputedRef<string>, handler: () => Promise<unknown>) {
    function entry() {
      const value = vue.toValue(key)
      let state = cache.get(value)
      if (!state) {
        const data = vue.ref<unknown>()
        const error = vue.ref<unknown>()
        const status = vue.ref('pending')
        const refresh = async () => {
          status.value = 'pending'
          error.value = undefined
          try {
            data.value = await handler()
            status.value = 'success'
          }
          catch (cause) {
            error.value = cause
            status.value = 'error'
          }
        }
        state = { data, error, status, refresh }
        cache.set(value, state)
        void refresh()
      }
      return state
    }
    entry()
    vue.watch(key, () => {
      entry()
    })
    return {
      data: vue.computed({ get: () => entry().data.value, set: (value) => { entry().data.value = value } }),
      error: vue.computed(() => entry().error.value), status: vue.computed(() => entry().status.value),
      refresh: () => entry().refresh(),
    }
  }
  const scope = vue.effectScope()
  function mount(): Panel {
    const output = { exports: {} as { default?: { setup: (props: unknown, context: unknown) => Panel } } }
    const globals = {
      ...vue, URL, sessionStorage, useAsyncData, setTimeout, clearTimeout,
      module: output, exports: output.exports,
      require: (name: string) => {
        if (name === 'vue') return vue
        if (name === '~/utils/purchase') return pricing
        if (name === '~/utils/api') return apiHelpers
        if (name === '~/utils/paymentContinuation') return continuation
        if (name === '~/utils/checkoutAttempt') return { checkoutTabKey, pendingOrderKey, planChangeKey }
        throw new Error(`Unexpected module ${name}`)
      },
      onBeforeUnmount: () => {},
      onMounted: (fn: () => void) => fn(),
      useState: (key: string, init: () => unknown) => {
        if (!state.has(key)) state.set(key, vue.ref(init()))
        return state.get(key)
      },
      useId: () => `panel-${++serial}`,
      useAccount: () => ({ user, revision, loggedIn: vue.computed(() => !!user.value) }),
      useLocale: () => ({ locale, localeTag: vue.ref('en-US'), t: (value: string) => value, date: (value: string) => value, money: (value: number, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value) }),
      useSheet: () => ({ openSheet: () => assert.fail('fixture is signed in') }),
      useSessionBinding: () => ({ checkSignal: () => false, confirmationRequired: vue.ref(false) }),
      useRoute: () => ({ path: '/recharge', fullPath: '/recharge', params: {} }),
      usePayment: () => ({
        checkoutActive: vue.computed(() => !!active[String(user.value.id)]),
        beginCheckout: (value: CheckoutAttempt) => requests.begin({ ...value, userId: String(user.value.id), id: `attempt-${++serial}` }),
        finishCheckout: requests.complete,
        endCheckout: requests.end,
      }),
      refreshNuxtData: async () => {},
      navigateTo: async (url: string) => { redirects.push(url) },
      window: {
        location: { origin: 'https://reader.example.test' },
        open: () => {
          const popup = {
            closed: false,
            sessionStorage: { setItem: () => {} },
            location: { replace: (url: string) => redirects.push(url) },
            close: () => { popup.closed = true },
          }
          closeProviderWindow = popup.close
          return popup
        },
      },
      useApi: () => async (path: string, options: { query?: Record<string, unknown>, body?: Record<string, unknown> } = {}) => {
        calls.push({ path, options })
        const payName = options.query?.payName
        const claimed = storage.get(pricing.firstSubscriptionOfferKey(String(user.value.id))) === '1'
        const cost = payName === 'Stripe' ? stripePrice : claimed ? '7.99' : '19.99'
        const member = [
          { id: 21, title: 'Weekly', cost, payName, firstPeriodCost: payName ? cost : null, renewalCost: payName ? '19.99' : null, currency: 'USD', priceFinal: payName === 'Pay Pal', taxPending: payName === 'Stripe', ...product },
          ...otherProducts.map(item => ({ ...item, payName, currency: 'USD', priceFinal: true })),
        ]
        if (path === '/payment/subscription/list') return { code: 0, data: subscriptions }
        if (path === '/payment/subscription/plan/change/list') return { code: 0, data: changes }
        if (path === '/payment/subscription/price/list') {
          return { code: 0, data: member.map(item => ({ ...item, name: item.title, currentCost: item.cost, originalCost: item.original_cost })) }
        }
        const data = path === '/api/config/goods'
          ? {
              member,
              disposable_coin: [
                { id: 21, coin: 100, cost: '4.99' },
                { id: 22, coin: 300, cost: payName ? '11.99' : '12.99' },
              ],
            }
          : path === '/api/config/pay/way' ? [{ id: 2, name: 'Pay Pal', status: 1 }, { id: 1, name: 'Stripe', status: 1 }] : await createOrder()
        return { code: 0, data }
      },
    }
    runInNewContext(compiled, globals)
    return scope.run(() => output.exports.default!.setup(vue.reactive({ kind }), { expose: () => {}, emit: () => {} }))!
  }
  return {
    mount, scope, calls, redirects, user, revision, storage, kind,
    closeProviderWindow: () => closeProviderWindow(),
    setSubscriptions: (value: SubscriptionListVO) => { subscriptions = value },
    setPlanChanges: (value: SubscriptionPlanChangeListVO) => { changes = value },
    setPrice: (price: string) => {
      stripePrice = price
    },
    setOrder: (value: typeof createOrder) => {
      createOrder = value
    },
  }
}

test('a cancelled renewal still allows a new subscription at the confirmed first payment', async (t) => {
  const app = fixture({ month: 3, original_cost: '59.99', firstPeriodCost: '29.990' })
  t.after(() => app.scope.stop())
  app.setSubscriptions({ active: [{ memberId: 21, status: 2, autoRenew: 0, payName: 'Stripe' }] })
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()

  assert.equal(panel.goods.value[0]?.pricing.monthly, 29.99 / 3)
  assert.equal(panel.goods.value[0]?.pricing.original, 59.99)
  assert.equal(panel.goods.value[0]?.pricing.discount, 50)
  assert.equal(app.calls.some(call => call.path === '/payment/subscription/plan/change/list'), false)
  await panel.checkout()
  assert.equal(app.calls.find(call => call.path === '/api/payment/member')?.options.body?.expectedAmount, '29.990')
})

test('active subscribers see renewal quotes and schedule a change without creating a payment order', async (t) => {
  const app = fixture({ week: 4 }, [{ id: 22, week: 12, firstPeriodCost: 37.80, renewalCost: 83.99 }])
  t.after(() => app.scope.stop())
  app.setSubscriptions({ active: [{ memberId: 21, status: 1, autoRenew: 1, payName: 'Stripe' }] })
  const plans = [{ memberId: 21, periodWeeks: 4, canSelect: 0 }, { memberId: 22, periodWeeks: 12, canSelect: 1 }]
  app.setPlanChanges({ currentMemberId: 21, selectedMemberId: 21, canChange: 1, plans })
  const panel = app.mount()
  assert.equal(panel.goods.value.length, 0)
  await settle()

  assert.equal(panel.goods.value[0]?.badge, '')
  assert.equal(panel.ready.value, false)
  panel.selected.value = 22
  assert.equal(panel.goods.value[1]?.charge, 83.99)
  assert.equal(panel.goods.value[1]?.description, '$83.99 every 12 weeks')
  assert.equal(panel.goods.value[1]?.pricing.discount, 0)
  assert.equal(panel.ready.value, true)
  app.setOrder(async () => {
    app.setPlanChanges({ currentMemberId: 21, selectedMemberId: 22, canChange: 1, changeScheduled: 1, changeStatus: 2, plans })
    return { plan_change_scheduled: true, plan_change_status: 2 }
  })
  await panel.checkout()

  const body = app.calls.find(call => call.path === '/api/payment/member')!.options.body!
  assert.equal(body.memberId, 22)
  assert.equal(body.payName, 'Stripe')
  assert.equal(Object.hasOwn(body, 'expectedAmount'), false)
  assert.equal(app.calls.filter(call => call.path === '/payment/subscription/plan/change/list').length, 2)
  assert.equal(app.calls.some(call => call.path === '/payment/orderQuery'), false)
  assert.deepEqual(app.redirects, [])
  assert.equal(panel.goods.value[0]?.badge, '')
  assert.equal(panel.goods.value[1]?.badge, '')
  assert.equal(panel.ready.value, false)
  assert.match(panel.message.value, /No charge today/)
})

test('a missing renewal quote never falls back to the first payment or allows a plan change', async (t) => {
  const app = fixture({ week: 4 }, [{ id: 22, week: 12, firstPeriodCost: 37.80 }])
  t.after(() => app.scope.stop())
  app.setSubscriptions({ active: [{ memberId: 21, status: 1, autoRenew: 1, payName: 'Stripe' }] })
  app.setPlanChanges({ currentMemberId: 21, canChange: 1, plans: [{ memberId: 21, periodWeeks: 4 }, { memberId: 22, periodWeeks: 12, canSelect: 1 }] })
  const panel = app.mount()
  await settle()
  panel.selected.value = 22
  assert.equal(panel.goods.value[1]?.charge, undefined)
  assert.equal(panel.ready.value, false)
  await panel.checkout()
  assert.equal(app.calls.some(call => call.path === '/api/payment/member'), false)
})

test('provider approval returns to recharge without saving a new order', async (t) => {
  const app = fixture({ week: 4 }, [{ id: 22, week: 12, firstPeriodCost: 37.80, renewalCost: 83.99 }])
  t.after(() => app.scope.stop())
  app.setSubscriptions({ active: [{ memberId: 21, status: 1, autoRenew: 1, payName: 'Stripe' }] })
  app.setPlanChanges({ currentMemberId: 21, canChange: 1, plans: [{ memberId: 21, periodWeeks: 4 }, { memberId: 22, periodWeeks: 12, canSelect: 1 }] })
  app.setOrder(async () => ({ plan_change_status: 1, url: 'https://checkout.example.test/approve' }))
  const panel = app.mount()
  await settle()
  panel.selected.value = 22
  await panel.checkout()

  assert.deepEqual(app.redirects, ['https://checkout.example.test/approve'])
  assert.equal([...app.storage].find(([key]) => key.startsWith(planChangeKey('91') + ':'))?.[1], '/recharge')
  assert.equal(app.storage.has(pendingOrderKey('91')), false)
  assert.equal(panel.goods.value[1]?.badge, '')
})

test('shared panels restore an existing offer and submit its matching discount flag', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  app.storage.set(pricing.firstSubscriptionOfferKey('91'), '1')
  const first = app.mount()
  const second = app.mount()
  await settle()
  void second.ready.value
  await settle()
  assert.equal(app.calls.filter(call => call.options.query?.discounts === 1).length, 0)
  assert.equal(second.goods.value[0]?.currentCost, 7.99)
  assert.equal(second.discountClaimed.value, true)
  await second.checkout()
  const order = app.calls.find(call => call.path === '/api/payment/member')!
  assert.equal(order.options.body?.memberId, 21)
  assert.equal(order.options.body?.payName, 'Pay Pal')
  assert.equal(order.options.body?.discounts, '1')
  assert.equal(order.options.body?.expectedAmount, '7.99')
  assert.equal(app.redirects[0], 'https://checkout.example.test/1')
  const attempt = new URL(String(order.options.body?.targetUrl)).searchParams.get('paymentReturn')!
  assert.equal(JSON.parse(app.storage.get(pendingOrderKey('91', attempt))!).orderId, 'order-1')
  await second.refresh()
  assert.equal(first.discountClaimed.value, true)
})

test('only in-flight clicks deduplicate and each later click creates a new order', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  let resolve!: (value: PaymentCreateVO) => void
  app.setOrder(() => new Promise((done) => {
    resolve = done
  }))
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()
  const first = panel.checkout()
  await panel.checkout()
  assert.equal(app.calls.filter(call => call.path === '/api/payment/member').length, 1)
  resolve({ order_id: 'new-order', url: null })
  await first
  app.setOrder(async () => ({ order_id: 'second-order', url: null }))
  await panel.checkout()
  const orders = app.calls.filter(call => call.path === '/api/payment/member')
  assert.equal(orders.length, 2)
  assert.deepEqual(orders.map((order, index) => {
    const target = new URL(String(order.options.body?.targetUrl))
    const cancel = new URL(String(order.options.body?.cancelUrl))
    const attempt = target.searchParams.get('paymentReturn')!
    assert.equal(target.pathname, '/recharge')
    assert.equal(cancel.pathname, '/recharge')
    assert.equal(cancel.searchParams.get('paymentReturn'), attempt)
    assert.equal(cancel.searchParams.get('paymentCancelled'), '1')
    assert.equal(app.redirects[index], target.pathname + target.search)
    return JSON.parse(app.storage.get(pendingOrderKey('91', attempt))!).orderId
  }), ['new-order', 'second-order'])
})

test('scheduled changes without a new order handle approval URLs without starting order verification', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  app.setOrder(async () => ({ plan_change_scheduled: true, effective_date: '2026-12-17', url: 'https://checkout.example.test/approve' }))
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()
  await panel.checkout()
  assert.equal(app.storage.has(pendingOrderKey('91')), false)
  assert.equal([...app.storage].find(([key]) => key.startsWith(planChangeKey('91') + ':'))?.[1], '/recharge')
  assert.deepEqual(app.redirects, ['https://checkout.example.test/approve'])
  assert.equal(app.calls.some(call => call.path === '/payment/orderQuery'), false)
})

test('closing the payment window while an order is being created leaves checkout ready to try again', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()

  app.setOrder(async () => {
    app.closeProviderWindow()
    return { order_id: 'closed-window-order', url: 'https://checkout.example.test/closed' }
  })
  await panel.checkout()
  assert.equal(panel.message.value, '')
  assert.deepEqual(app.redirects, [])

  app.setOrder(async () => ({ order_id: 'new-order', url: 'https://checkout.example.test/new' }))
  await panel.checkout()
  assert.equal(app.calls.filter(call => call.path === '/api/payment/member').length, 2)
  assert.deepEqual(app.redirects, ['https://checkout.example.test/new'])
})

test('account changes discard stale prices and prevent a late checkout response from redirecting', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  app.storage.set(pricing.firstSubscriptionOfferKey('91'), '1')
  let resolve!: (value: PaymentCreateVO) => void
  app.setOrder(() => new Promise((done) => {
    resolve = done
  }))
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()
  const checkout = panel.checkout()
  app.user.value = { id: 92 }
  app.revision.value++
  assert.equal(panel.discountClaimed.value, false)
  assert.equal(panel.goods.value.length, 0)
  resolve({ order_id: 'previous-account-order', url: 'https://checkout.example.test/old' })
  await checkout
  assert.deepEqual(app.redirects, [])
  assert.equal(app.storage.has(pendingOrderKey('92')), false)
})

test('a provider change requires a fresh quote and preserves the exact confirmed decimal', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  const panel = app.mount()
  await settle()
  panel.payName.value = 'Stripe'
  assert.equal(panel.ready.value, false)
  assert.equal(panel.quoteLoading.value, true)
  assert.equal(panel.plansLoading.value, true)
  await panel.checkout()
  assert.equal(app.calls.some(call => call.path === '/api/payment/member'), false)
  await settle()
  assert.equal(panel.ready.value, true)
  assert.equal(panel.quoteLoading.value, false)
  assert.equal(panel.plansLoading.value, false)
  await panel.checkout()
  const order = app.calls.find(call => call.path === '/api/payment/member')!
  assert.equal(order.options.body?.expectedAmount, '9.990')
  assert.equal(order.options.body?.payName, 'Stripe')
  assert.equal(order.options.body?.discounts, undefined)
})

test('selecting a different plan reuses the provider quote and submits that plan’s price', async (t) => {
  const app = fixture({ week: 1 }, [{ id: 22, title: 'Four weeks', week: 4, cost: '27.96', firstPeriodCost: '12.580' }])
  t.after(() => app.scope.stop())
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()
  const quoteCalls = () => app.calls.filter(call => call.path === '/payment/subscription/price/list' && call.options.query?.payName)
  assert.equal(quoteCalls().length, 1)

  panel.selected.value = 22
  assert.equal(panel.ready.value, true)
  assert.equal(panel.quoteLoading.value, false)
  assert.equal(panel.plansLoading.value, false)
  await settle()
  assert.equal(quoteCalls().length, 1)
  await panel.checkout()

  const order = app.calls.find(call => call.path === '/api/payment/member')!
  assert.equal(order.options.body?.memberId, 22)
  assert.equal(order.options.body?.expectedAmount, '12.580')
})

test('switching to coins and selecting a pack reuse the catalog and provider quote', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()
  const requestsBeforeSelection = app.calls.length
  assert.equal(panel.goods.value[0]?.charge, '19.99')

  app.kind.value = 'coin'
  assert.equal(panel.goods.value[0]?.charge, 4.99)
  panel.selected.value = 22
  assert.equal(panel.goods.value[1]?.charge, 11.99)
  assert.equal(panel.ready.value, true)
  assert.equal(panel.plansLoading.value, false)
  await settle()
  assert.equal(app.calls.length, requestsBeforeSelection)

  await panel.checkout()
  const order = app.calls.find(call => call.path === '/api/payment/coin')!
  assert.equal(order.options.body?.coinId, 22)
})

test('a rejected price refreshes the quote and waits for a second confirmation', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  app.setOrder(async () => {
    throw new apiHelpers.ApiError('Price changed.', -1)
  })
  const panel = app.mount()
  await settle()
  panel.payName.value = 'Stripe'
  void panel.ready.value
  await settle()
  app.setPrice('11.50')
  await panel.checkout()
  assert.equal(app.calls.filter(call => call.path === '/api/payment/member').length, 1)
  assert.match(panel.message.value, /Price changed/)
  app.setOrder(async () => ({ order_id: 'next-order' }))
  await panel.checkout()
  assert.deepEqual(app.calls.filter(call => call.path === '/api/payment/member').map(call => call.options.body?.expectedAmount), ['9.990', '11.50'])
})

test('an expired offer can be omitted after rejection without automatically placing a new order', async (t) => {
  const app = fixture()
  t.after(() => app.scope.stop())
  app.storage.set(pricing.firstSubscriptionOfferKey('91'), '1')
  const panel = app.mount()
  await settle()
  void panel.ready.value
  await settle()
  app.setOrder(async () => {
    throw new apiHelpers.ApiError('The offer expired.', -1)
  })
  await panel.checkout()
  panel.clearRejectedOffer()
  assert.equal(panel.discountClaimed.value, false)
  assert.equal(app.calls.filter(call => call.path === '/api/payment/member').length, 1)
  panel.payName.value = 'Stripe'
  void panel.ready.value
  await settle()
  app.setOrder(async () => ({ order_id: 'standard-order' }))
  await panel.checkout()
  const requests = app.calls.filter(call => call.path === '/api/payment/member')
  assert.equal(requests.length, 2)
  assert.equal(requests[0]?.options.body?.discounts, '1')
  assert.equal(requests[1]?.options.body?.discounts, undefined)
})
