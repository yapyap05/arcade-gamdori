// 오프라인 모드 랭킹: Supabase scores 표(게임 × 유저별 최고점 1건)와 같은 의미로 localStorage에 저장.
// { [gameId]: { [userId]: { userId, nickname, score, createdAt } } }
const KEY = 'gamdori:mock-boards'
const OLD = /^(.*)_(casual|competitive)$/ // v2.93 까지의 모드별 보드 → 게임별로 합침 (높은 점수)

function read() {
  let all
  try { all = JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} }
  if (!Object.keys(all).some((k) => OLD.test(k))) return all
  const out = {}
  Object.entries(all).forEach(([k, rows]) => {
    const gameId = k.match(OLD)?.[1] ?? k
    const b = (out[gameId] ||= {})
    Object.values(rows).forEach((r) => { if (!b[r.userId] || b[r.userId].score < r.score) b[r.userId] = r })
  })
  save(out)
  return out
}
const save = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)) } catch {} }

export const mockScores = {
  async submit({ user, gameId, score }) {
    const all = read()
    const b = (all[gameId] ||= {})
    if (b[user.id] && b[user.id].score >= score) return // 최고점만 유지
    b[user.id] = { userId: user.id, nickname: user.nickname, score, createdAt: new Date().toISOString() }
    save(all)
  },
  async top({ gameId, limit = 20 }) {
    const b = read()[gameId] || {}
    return Object.values(b).sort((a, c) => c.score - a.score).slice(0, limit)
  },
  // 게임별 { n: 랭킹 기록 수, top: 1위 점수 }
  async stats() {
    const out = {}
    Object.entries(read()).forEach(([gameId, rows]) => {
      const list = Object.values(rows)
      if (list.length) out[gameId] = { n: list.length, top: Math.max(...list.map((r) => r.score)) }
    })
    return out
  },
  // 내 게임별 최고점 (기록 탭용) → { gameId: { score, at } }
  async mine({ userId }) {
    const out = {}
    Object.entries(read()).forEach(([gameId, rows]) => {
      const r = rows[userId]
      if (r) out[gameId] = { score: r.score, at: Date.parse(r.createdAt) }
    })
    return out
  },
  async myRank({ userId, gameId }) {
    const rows = await mockScores.top({ gameId, limit: 100000 })
    const i = rows.findIndex((r) => r.userId === userId)
    return i < 0 ? null : { rank: i + 1, score: rows[i].score }
  },
}
