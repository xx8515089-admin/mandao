<script setup lang="ts">
// Import the used icons directly so development SSR does not load the entire icon library.
import Pause from 'lucide-vue-next/dist/esm/icons/pause.js'
import Play from 'lucide-vue-next/dist/esm/icons/play.js'
import ChartNoAxesCombined from 'lucide-vue-next/dist/esm/icons/chart-no-axes-combined.js'
import BookUser from 'lucide-vue-next/dist/esm/icons/book-user.js'
import Mail from 'lucide-vue-next/dist/esm/icons/mail.js'
import Share2 from 'lucide-vue-next/dist/esm/icons/share-2.js'
import ArrowRight from 'lucide-vue-next/dist/esm/icons/arrow-right.js'
import ArrowLeft from 'lucide-vue-next/dist/esm/icons/arrow-left.js'
import Search from 'lucide-vue-next/dist/esm/icons/search.js'
import BookOpen from 'lucide-vue-next/dist/esm/icons/book-open.js'
import Bookmark from 'lucide-vue-next/dist/esm/icons/bookmark.js'
import ChevronRight from 'lucide-vue-next/dist/esm/icons/chevron-right.js'
import ChevronLeft from 'lucide-vue-next/dist/esm/icons/chevron-left.js'
import ChevronDown from 'lucide-vue-next/dist/esm/icons/chevron-down.js'
import ChevronUp from 'lucide-vue-next/dist/esm/icons/chevron-up.js'
import Sparkles from 'lucide-vue-next/dist/esm/icons/sparkles.js'
import Flame from 'lucide-vue-next/dist/esm/icons/flame.js'
import Compass from 'lucide-vue-next/dist/esm/icons/compass.js'
import Grid2X2 from 'lucide-vue-next/dist/esm/icons/grid-2x2.js'
import Trophy from 'lucide-vue-next/dist/esm/icons/trophy.js'
import Check from 'lucide-vue-next/dist/esm/icons/check.js'
import X from 'lucide-vue-next/dist/esm/icons/x.js'
import Menu from 'lucide-vue-next/dist/esm/icons/menu.js'
import Star from 'lucide-vue-next/dist/esm/icons/star.js'
import Clock from 'lucide-vue-next/dist/esm/icons/clock.js'
import SlidersHorizontal from 'lucide-vue-next/dist/esm/icons/sliders-horizontal.js'
import Heart from 'lucide-vue-next/dist/esm/icons/heart.js'
import Sun from 'lucide-vue-next/dist/esm/icons/sun.js'
import Moon from 'lucide-vue-next/dist/esm/icons/moon.js'
import List from 'lucide-vue-next/dist/esm/icons/list.js'
import RotateCcw from 'lucide-vue-next/dist/esm/icons/rotate-ccw.js'
import Rocket from 'lucide-vue-next/dist/esm/icons/rocket.js'
import Coffee from 'lucide-vue-next/dist/esm/icons/coffee.js'
import Feather from 'lucide-vue-next/dist/esm/icons/feather.js'
import Fingerprint from 'lucide-vue-next/dist/esm/icons/fingerprint.js'
import WandSparkles from 'lucide-vue-next/dist/esm/icons/wand-sparkles.js'
import Plus from 'lucide-vue-next/dist/esm/icons/plus.js'
import UserRound from 'lucide-vue-next/dist/esm/icons/user-round.js'
import Wallet from 'lucide-vue-next/dist/esm/icons/wallet.js'
import History from 'lucide-vue-next/dist/esm/icons/history.js'
import Settings from 'lucide-vue-next/dist/esm/icons/settings.js'
import Crown from 'lucide-vue-next/dist/esm/icons/crown.js'
import MessageSquare from 'lucide-vue-next/dist/esm/icons/message-square.js'
import Shield from 'lucide-vue-next/dist/esm/icons/shield.js'
import FileText from 'lucide-vue-next/dist/esm/icons/file-text.js'
import LogOut from 'lucide-vue-next/dist/esm/icons/log-out.js'
import Receipt from 'lucide-vue-next/dist/esm/icons/receipt.js'
import Globe from 'lucide-vue-next/dist/esm/icons/globe.js'
import Lock from 'lucide-vue-next/dist/esm/icons/lock.js'
import Eye from 'lucide-vue-next/dist/esm/icons/eye.js'
import EyeOff from 'lucide-vue-next/dist/esm/icons/eye-off.js'
import Trash2 from 'lucide-vue-next/dist/esm/icons/trash-2.js'

const icons = {
  Pause,
  Play,
  ChartNoAxesCombined,
  BookUser,
  Mail,
  Share2,
  ArrowRight,
  ArrowLeft,
  Search,
  BookOpen,
  Bookmark,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Flame,
  Compass,
  Grid2X2,
  Trophy,
  Check,
  X,
  Menu,
  Star,
  Clock,
  SlidersHorizontal,
  Heart,
  Sun,
  Moon,
  List,
  RotateCcw,
  Rocket,
  Coffee,
  Feather,
  Fingerprint,
  WandSparkles,
  Plus,
  UserRound,
  Wallet,
  History,
  Settings,
  Crown,
  MessageSquare,
  Shield,
  FileText,
  LogOut,
  Receipt,
  Globe,
  Lock,
  Eye,
  EyeOff,
  Trash2,
}
defineProps<{ name: keyof typeof icons, size?: number }>()
</script>

<template>
  <component
    :is="icons[name]"
    :size="size || 20"
    :stroke-width="1.7"
    aria-hidden="true"
  />
</template>
