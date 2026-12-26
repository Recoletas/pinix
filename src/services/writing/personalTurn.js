import { authoringTurn } from '../../../community/authoringTurn.mjs'
import { lastBookStep } from '../../../community/bookTools.mjs'
import {
  fillMessages,
  reviewMessages,
  reviewResult,
  trialText,
} from '../../../community/manuscriptPrompts.mjs'
import { modelConfig, readKey } from '../../platform/network/personalProvider'
import { providerTurn } from './providerClient'

export async function personalTurn(item, owner, input, signal, delta, runTools) {
  if (input.kind !== 'manuscript' && input.kind !== 'story') throw Error('涉及社区原作的请求请使用服务提供的模型。')
  if (input.picture && !item.vision) throw Error('当前模型不支持看图，请移除附图或换模型。')
  if (!navigator.onLine) throw Error('请恢复网络后再发送。')
  const key = await readKey(owner, item.personal)
  if (!key) throw Error('请点模型名，在个人 API 中重新输入密钥。')
  const config = modelConfig(item.personal, item, key)
  signal.throwIfAborted()
  const started = performance.now()
  const limit = AbortSignal.any([signal, AbortSignal.timeout(60000)])
  let receipt
  async function complete(messages, _, chunk) {
    const response = runTools
      ? await runTools((history, tools) =>
          providerTurn(config, [...messages, ...history], { signal: limit, tools, answerOnly: lastBookStep(history) }),
        )
      : await providerTurn(config, messages, {
          signal: limit,
          maxOutput: input.mode === 'story' ? Math.min(config.maxOutputTokens || 1200, 1200) : undefined,
          picture: input.picture,
          delta: chunk ? (text) => {
            chunk(text)
            delta(text)
          } : input.mode === 'story' ? delta : undefined,
        })
    receipt = {
      usage: response.usage,
      tokens: response.usage?.totalTokens,
      reportedModel: response.model,
      lookup: response.lookup,
    }
    return { text: response.text, tokens: receipt.tokens }
  }
  const result =
    input.mode === 'ask'
      ? await authoringTurn({ ...input, lookup: !!runTools }, config, limit, complete, () => ({
          ok: true,
          model: item.model,
          requestModels: true,
        }))
      : await complete(input.mode === 'check' ? reviewMessages(input) : fillMessages(input))
  limit.throwIfAborted()
  return {
    ...(input.mode === 'check'
      ? reviewResult(result.text, input)
      : { text: trialText(result.text, input.mode, input.text, input) }),
    ...receipt,
    elapsedMs: Math.round(performance.now() - started),
    inputChars: result.inputChars,
    model: item.model,
    provider: item.provider,
  }
}
