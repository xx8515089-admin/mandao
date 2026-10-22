// Lucide 0.468 ships types for its barrel, but not its individual ESM files.
declare module 'lucide-vue-next/dist/esm/icons/*.js' {
  import type { LucideIcon } from 'lucide-vue-next'

  const icon: LucideIcon
  export default icon
}
