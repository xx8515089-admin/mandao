export function chapterPurchaseValues(chapterCoins: unknown, accountBalance: unknown) {
  const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
  const price = valid(chapterCoins) ? chapterCoins : null
  const balance = valid(accountBalance) ? accountBalance : null
  return { price, balance, insufficient: price !== null && balance !== null && balance < price }
}
