export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const cancelled = getQuery(event).cancelled ? '&paymentCancelled=1' : ''
  return sendRedirect(event, `/bookshelf?paymentReturn=legacy${cancelled}`, 302)
})
