import { proxyBackend } from '../../utils/backendProxy'

export default defineEventHandler(event => proxyBackend(event, getRouterParam(event, 'path') || ''))
