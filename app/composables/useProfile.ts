const PROFILE_KEY = 'mando-profile-v1'
export function useProfile() {
  const profile = useState('reader-profile', () => ({
    nickname: 'Comic Reader',
    bio: '',
    color: '#ff7043',
  }))
  const ready = useState('reader-profile-ready', () => false)
  const storageError = ref(false)
  onMounted(() => {
    if (ready.value) return
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null')
      if (saved && typeof saved.nickname === 'string' && saved.nickname.trim()) {
        profile.value = {
          nickname:
            saved.nickname === '漫画读者' ? 'Comic Reader' : saved.nickname.trim().slice(0, 20),
          bio: typeof saved.bio === 'string' ? saved.bio.slice(0, 80) : '',
          color: ['#ff7043', '#a58aff', '#64c4a4', '#64a9ed'].includes(saved.color)
            ? saved.color
            : '#ff7043',
        }
      }
    }
    catch {
      storageError.value = true
    }
    ready.value = true
  })
  function save(nickname: string, bio: string, color: string) {
    profile.value = { nickname: nickname.trim().slice(0, 20), bio: bio.trim().slice(0, 80), color }
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile.value))
      storageError.value = false
      return true
    }
    catch {
      storageError.value = true
      return false
    }
  }
  return { profile, save, storageError }
}
