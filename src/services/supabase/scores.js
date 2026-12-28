import { getSupabase } from './client'

// 표 구조: scores(game_id, user_id, nickname, score, updated_at) — 게임·유저별 최고점 1건

/* ───── 1분 캐시: 같은 랭킹을 다시 열면 저장된 결과 사용 (요청 수 절약) ───── */
const TTL = 60 * 1000
const cache = new Map() // key -> { at, value }
async function cached(key, load) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.value
  const value = await load()
  cache.set(key, { at: Date.now(), value })
  return value
}
// 내 점수를 저장하면 그 게임의 캐시와 전체 집계(all|…)만 지움
const invalidate = (gameId) => { for (const k of cache.keys()) if (k.startsWith(gameId + '|') || k.startsWith('all|')) cache.delete(k) }

/** 저장 실패 사유를 화면용으로 구분: error.reason = 'rejected' | 'network' */
function wrap(e) {
  const err = new Error(e?.message || 'submit failed')
  err.reason = e?.code === '42501' || e?.code === '22023' ? 'rejected' : 'network'
  return err
}

export const supabaseScores = {
  async submit({ gameId, score }) {
    const sb = await getSupabase()
    const { error } = await sb.rpc('submit_score', { p_game: gameId, p_score: score })
    if (error) throw wrap(error)
    invalidate(gameId)
  },

  async top({ gameId, limit = 20 }) {
    return cached(`${gameId}|top|${limit}`, async () => {
      const sb = await getSupabase()
      const { data, error } = await sb.from('scores')
        .select('user_id, nickname, score, updated_at')
        .eq('game_id', gameId)
        .order('score', { ascending: false })
        .order('updated_at', { ascending: true })
        .limit(limit)
      if (error) throw error
      return data.map((r) => ({ userId: r.user_id, nickname: r.nickname, score: r.score, createdAt: r.updated_at }))
    })
  },

  // 게임별 { n: 랭킹 기록 수, top: 1위 점수 }
  async stats() {
    return cached('all|stats', async () => {
      const sb = await getSupabase()
      const { data, error } = await sb.rpc('board_stats')
      if (error) throw error
      const out = {}
      data.forEach((r) => { out[r.game_id] = { n: Number(r.n), top: r.top } })
      return out
    })
  },

  // 내 게임별 최고점 (기록 탭용) → { gameId: { score, at } }
  async mine({ userId }) {
    return cached(`all|mine|${userId}`, async () => {
      const sb = await getSupabase()
      const { data, error } = await sb.from('scores').select('game_id, score, updated_at').eq('user_id', userId)
      if (error) throw error
      return Object.fromEntries(data.map((r) => [r.game_id, { score: r.score, at: Date.parse(r.updated_at) }]))
    })
  },

  // 내 최고점 → 나보다 높은 사람 수 + 1 (개수만 세고 행은 받지 않음)
  async myRank({ userId, gameId }) {
    return cached(`${gameId}|rank|${userId}`, async () => {
      const sb = await getSupabase()
      const { data: mine, error } = await sb.from('scores').select('score').eq('game_id', gameId).eq('user_id', userId).maybeSingle()
      if (error) throw error
      if (!mine) return null
      const { count, error: e2 } = await sb.from('scores').select('user_id', { count: 'exact', head: true }).eq('game_id', gameId).gt('score', mine.score)
      if (e2) throw e2
      return { rank: (count ?? 0) + 1, score: mine.score }
    })
  },
}
