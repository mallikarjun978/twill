import { GOAL, RING_SIZE, isSafeCell, isThreadCell, ringIndexFor } from './board'
import {
  currentPlayer,
  legalMoves,
  playerIndexOf,
  piecesOf,
} from './game'
import type { AbilityTarget, GameState, Move, Piece } from './types'

function scoreMove(state: GameState, move: Move): number {
  const piece = state.pieces.find((p) => p.id === move.pieceId)
  if (!piece) return -Infinity

  let score = move.to
  if (move.kind === 'finish') score += 60
  if (move.kind === 'launch') score += 14
  if (move.to >= RING_SIZE) return score

  const index = playerIndexOf(state, piece.playerId)
  const cell = ringIndexFor(index, move.to)

  if (isThreadCell(cell)) score += 6
  if (isSafeCell(cell)) score += 10
  else score -= 4

  if (!isSafeCell(cell)) {
    for (const rival of state.pieces) {
      if (rival.playerId === piece.playerId) continue
      if (rival.progress < 0 || rival.progress >= RING_SIZE || rival.shielded) continue
      const rivalCell = ringIndexFor(playerIndexOf(state, rival.playerId), rival.progress)
      if (rivalCell === cell) score += 28
    }
  }
  return score
}

/** Pick a move for the acting bot. Returns null when nothing is legal. */
export function chooseMove(state: GameState, rng: () => number): Move | null {
  const moves = legalMoves(state)
  if (moves.length === 0) return null
  const player = currentPlayer(state)

  if (player.difficulty === 'beginner') {
    return moves[Math.floor(rng() * moves.length)]
  }

  const noise = player.difficulty === 'normal' ? 4 : player.difficulty === 'advanced' ? 1 : 0
  const scored = moves.map((move) => ({ move, score: scoreMove(state, move) + rng() * noise }))
  scored.sort((a, b) => b.score - a.score)
  return scored[0].move
}

function threatLevel(state: GameState, piece: Piece): number {
  if (piece.progress < 0 || piece.progress >= RING_SIZE) return 0
  const index = playerIndexOf(state, piece.playerId)
  const cell = ringIndexFor(index, piece.progress)
  let threats = 0
  for (const rival of state.pieces) {
    if (rival.playerId === piece.playerId) continue
    if (rival.progress < 0 || rival.progress >= RING_SIZE) continue
    const rivalCell = ringIndexFor(playerIndexOf(state, rival.playerId), rival.progress)
    const distance = (cell - rivalCell + RING_SIZE) % RING_SIZE
    if (distance >= 1 && distance <= 6) threats += 1
  }
  return threats
}

/** Pick an ability to spend before rolling or moving. Only stronger bots do this. */
export function chooseAbility(state: GameState, rng: () => number): AbilityTarget | null {
  const player = currentPlayer(state)
  if (player.isBot === false) return null
  if (player.threads < 1 || state.abilityUsed) return null
  if (player.difficulty === 'beginner') return null
  const roomy = player.threads >= 2

  const mine = piecesOf(state, player.id).filter((p) => p.progress >= 0 && p.progress < GOAL)
  const exposed = mine
    .map((piece) => ({ piece, threat: threatLevel(state, piece) }))
    .sort((a, b) => b.threat - a.threat)[0]
  if (roomy && exposed && exposed.threat > 0 && !exposed.piece.shielded) {
    return { ability: 'shield', pieceId: exposed.piece.id }
  }

  if (player.difficulty === 'advanced' || player.difficulty === 'expert') {
    const rival = state.pieces
      .filter(
        (p) =>
          p.playerId !== player.id &&
          !p.shielded &&
          p.progress >= RING_SIZE - 7 &&
          p.progress < RING_SIZE,
      )
      .sort((a, b) => b.progress - a.progress)[0]
    if (rival && roomy && rng() < 0.7) return { ability: 'shift', pieceId: rival.id }
  }

  if (player.difficulty === 'expert' && state.phase === 'move' && state.dice !== null) {
    const total = state.dice + 2
    const canFinish = mine.some((p) => p.progress + total === GOAL)
    if (canFinish) return { ability: 'dash' }
  }

  return null
}
