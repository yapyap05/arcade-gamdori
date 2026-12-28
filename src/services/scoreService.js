import { isSupabaseEnabled } from './config'
import { mockScores } from './mock/scores'
import { supabaseScores } from './supabase/scores'

/**
 * ScoreAdapter 인터페이스 (mock / supabase 동일)
 *  submit({ user, gameId, score })   게임·유저별 최고점만 유지
 *  top({ gameId, limit })            -> [{ userId, nickname, score, createdAt }]  내림차순
 *  myRank({ userId, gameId })        -> { rank, score } | null
 *  mine({ userId })                  -> { gameId: { score, at } }  내 게임별 최고점
 *  stats()                           -> { gameId: { n: 랭킹 기록 수, top: 1위 점수 } }
 */
export const scoreService = isSupabaseEnabled ? supabaseScores : mockScores
