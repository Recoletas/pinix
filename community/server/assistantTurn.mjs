import { authoringTurn } from '../authoringTurn.mjs'
import { modelHealth } from './writingModels.mjs'
import { availableModels } from './visualModels.mjs'

export function assistantTurn(input, config, signal, complete) {
  const health = input.picture
    ? () => ({ ok: Boolean(availableModels().vision), model: input.model })
    : modelHealth
  return authoringTurn(input, config, signal, complete, health)
}
