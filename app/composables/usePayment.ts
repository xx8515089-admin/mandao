interface PendingOrder { orderId: string, userId: string, returnTo?: string }
const key = 'mando-pending-order-v1'
export function usePayment() {
  const pendingOrder = useState<PendingOrder | null>('payment-pending', () => null)
  const { user } = useAccount()
  function restore() {
    if (!import.meta.client) return
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
      pendingOrder.value = saved && typeof saved.orderId === 'string' && saved.userId === String(user.value?.id) ? saved : null
    }
    catch {
      pendingOrder.value = null
    }
  }
  function remember(orderId: string, returnTo?: string) {
    const safeReturn = returnTo && /^\/(read|comic)\/[\w-]+(?:\/\d+)?$/.test(returnTo) ? returnTo : '/bookshelf'
    pendingOrder.value = { orderId, userId: String(user.value?.id), returnTo: safeReturn }
    // Never start checkout if its order cannot be recovered on return.
    sessionStorage.setItem(key, JSON.stringify(pendingOrder.value))
  }
  function clear() {
    pendingOrder.value = null
    try {
      sessionStorage.removeItem(key)
    }
    catch { /* In-memory state is already cleared. */ }
  }
  watch(() => user.value?.id, () => {
    restore()
  })
  return { pendingOrder, restore, remember, clear }
}
