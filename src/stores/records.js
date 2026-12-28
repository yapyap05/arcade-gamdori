import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { useAuthStore } from './auth'
import { scoreService } from '../services/scoreService'

/**
 * 내 최고 기록 = 이 기기 기록과 서버(랭킹) 기록 중 높은 쪽
 *  - 기기: 로그인 불필요, 연습 판 포함. localStorage 'gamdori:best' = { [gameId]: { score, at } }
 *  - 서버: 로그인했을 때만 읽어 옴. 계정이 바뀌면 섞이지 않게 기기에는 저장하지 않음
 */
const KEY = 'gamdori:best'

function load() {
  let all
  try { all = JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} }
  // v2.93 까지의 { casual, competitive } → 높은 점수 하나로
  let changed = false
  for (const [id, r] of Object.entries(all)) {
    if (!r || typeof r.score === 'number') continue
    const pick = [r.casual, r.competitive].filter((x) => x?.score > 0).sort((a, b) => b.score - a.score)[0]
    if (pick) all[id] = pick
    else delete all[id]
    changed = true
  }
  if (changed) try { localStorage.setItem(KEY, JSON.stringify(all)) } catch {}
  return all
}

export const useRecordsStore = defineStore('records', () => {
  const auth = useAuthStore()
  const local = ref(load())
  const server = ref({})
  const syncFailed = ref(false)

  const best = computed(() => {
    const out = { ...local.value }
    for (const [id, r] of Object.entries(server.value)) if (r.score > (out[id]?.score ?? 0)) out[id] = r
    return out
  })

  // 계정을 빠르게 바꿔도 마지막 요청 결과만 반영
  let seq = 0
  async function sync() {
    const my = ++seq
    syncFailed.value = false
    if (!auth.isLoggedIn) { server.value = {}; return }
    try {
      const mine = await scoreService.mine({ userId: auth.user.id })
      if (my === seq) server.value = mine
    } catch {
      if (my === seq) syncFailed.value = true
    }
  }
  watch(() => (auth.isLoggedIn ? auth.user.id : null), () => { server.value = {}; sync() }, { immediate: true })

  /** 기기 기록을 갱신하고, 서버 기록까지 합쳐 최고 기록이면 true 반환 */
  function submit(gameId, score) {
    if (!(score > 0)) return false
    const isBest = score > (best.value[gameId]?.score ?? 0)
    if (score > (local.value[gameId]?.score ?? 0)) {
      local.value = { ...local.value, [gameId]: { score, at: Date.now() } }
      try { localStorage.setItem(KEY, JSON.stringify(local.value)) } catch {}
    }
    return isBest
  }

  return { best, syncFailed, sync, submit }
})
