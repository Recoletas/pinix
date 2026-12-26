import { z } from 'zod'
import { previewImage } from './sceneVisual.mjs'
import { bookTools } from '../bookTools.mjs'

const modelId = z.string().regex(/^[a-z0-9_-]{1,64}$/u)
const model = z.string().trim().min(1).max(200)
export const trialFields = {
  panelId: z.uuid().optional(),
  modelId: modelId.optional(),
  model: model.optional(),
  instruction: z.string().trim().min(1).max(500),
  text: z.string().max(3000),
  before: z.string().max(750),
  after: z.string().max(750),
  key: z.string().trim().max(1024).optional(),
}

// A standalone story never accepts a source, conversation or book tool result.
export const storyTrial = z.strictObject({
  kind: z.literal('story'),
  mode: z.literal('story'),
  keepOpening: z.boolean().optional(),
  instruction: trialFields.instruction,
  panelId: trialFields.panelId,
  modelId: trialFields.modelId,
  model: trialFields.model,
  key: trialFields.key,
})

// Deliberately no manuscript, chapter, account preferences, worldbook or media IDs.
const revision = z
  .strictObject({
    kind: z.literal('manuscript'),
    ...trialFields,
    mode: z.enum(['rewrite', 'continue', 'check']),
    direction: z.strictObject({ question: z.string().max(1000), answer: z.string().max(1500) }).optional(),
    evidence: z
      .array(
        z.strictObject({
          kind: z.enum(['fact', 'knowledge']),
          text: z.string().trim().min(1).max(360),
        }),
      )
      .max(6),
  })
  .refine((input) => input.mode === 'continue' || input.text.trim().length > 0)
  .refine((input) => input.mode !== 'check' || input.evidence.length > 0)

const history = z
  .array(
    z.strictObject({
      question: z.string().min(1).max(1000),
      answer: z.string().min(1).max(3000),
    }),
  )
  .max(3)
  .refine((turns) => turns.reduce((n, t) => n + t.question.length + t.answer.length, 0) <= 3000)
export const discussionInput = (origin) =>
  z
    .strictObject({
      ...origin,
      mode: z.literal('ask'),
      panelId: trialFields.panelId,
      model,
      modelId: modelId.optional(),
      instruction: z.string().trim().min(1).max(1000),
      text: trialFields.text,
      before: z.string().max(600).optional(),
      after: z.string().max(600).optional(),
      quote: z.string().max(1200),
      evidence: revision.shape.evidence,
      history,
      picture: previewImage.optional(),
      key: trialFields.key,
    })
    .refine((input) => !input.picture || (!input.key && (!input.modelId || input.modelId === 'vision')))
// Only device-side tool transcripts. The service chooses the system prompt,
// schema, profile and destination itself, and meters every model step.
const call = {
  toolCallId: z.string().min(1).max(160),
  toolName: z.enum(bookTools.map((t) => t.name)),
}
const lookup = z
  .array(
    z.discriminatedUnion('role', [
      z.strictObject({
        role: z.literal('assistant'),
        content: z.string().max(6000),
        parts: z
          .array(
            z.union([
              z.strictObject({ type: z.literal('text'), text: z.string().max(6000) }),
              z.strictObject({
                type: z.literal('tool-call'),
                ...call,
                input: z.strictObject({ query: z.string().max(100) }),
              }),
            ]),
          )
          .min(1)
          .max(7),
      }),
      z.strictObject({
        role: z.literal('tool'),
        name: call.toolName,
        toolCallId: call.toolCallId,
        parts: z
          .array(
            z.strictObject({
              type: z.literal('tool-result'),
              ...call,
              output: z.string().max(7200),
              isError: z.boolean(),
            }),
          )
          .length(1),
      }),
    ]),
  )
  .max(13)
export const manuscriptTrial = z.discriminatedUnion('mode', [
  revision,
  z.strictObject({
    ...trialFields,
    kind: z.literal('manuscript'),
    mode: z.literal('shots'),
    before: z.literal(''),
    after: z.literal(''),
    text: z.string().trim().min(1).max(3000),
  }),
  discussionInput({ kind: z.literal('manuscript'), lookup: lookup.optional() }).refine(
    (i) => !i.picture || !i.lookup,
  ),
])

export { reviewMessages, fillMessages, reviewResult } from '../manuscriptPrompts.mjs'
