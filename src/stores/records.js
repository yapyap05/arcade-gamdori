import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * 내 최고 기록 (이 기기에만 저장, 로그인 불필요, 연습 판 포함)
 * localStorage 'gamdori:best' = { [gameId]: { score, at } }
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
  const best = ref(load())

  /** 최고 기록이면 저장하고 true 반환 */
  function submit(gameId, score) {
    if (!(score > 0)) return false
    if (score <= (best.value[gameId]?.score ?? 0)) return false
    best.value = { ...best.value, [gameId]: { score, at: Date.now() } }
    try { localStorage.setItem(KEY, JSON.stringify(best.value)) } catch {}
    return true
  }

  return { best, submit }
})
