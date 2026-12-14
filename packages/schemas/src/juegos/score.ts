import type { GameContract } from './gameContract.schema.js'

export interface GameSubmission {
  hits: number
  total: number
  completed: boolean
  answers: unknown
}

export interface GameResult {
  score: number
  maxScore: number
  passed: boolean
  answers: unknown
}

export function scoreGame(
  config: GameContract['config'],
  { hits, total, completed, answers }: GameSubmission,
): GameResult {
  const centsPerHit = Math.round(config.pointsPerHit * 100)
  const score = (hits * centsPerHit) / 100
  const maxScore = (total * centsPerHit) / 100

  return {
    score,
    maxScore,
    passed: score >= config.passingScore && (completed || !config.requireCompletion),
    answers,
  }
}
