/**
 * One buffer per opened submission. A reply only acknowledges the mutation
 * that left the device, even if more text arrived while it was in flight.
 */
export function submissionBuffer() {
  let mutation, sending, previous

  function restore(row) {
    sending = undefined
    mutation = row ? row.mutationId || crypto.randomUUID() : undefined
    previous = row?.previousMutationId || undefined
  }
  return {
    get dirty() {
      return Boolean(mutation)
    },
    get pending() {
      return Boolean(mutation || sending)
    },
    edit() {
      mutation = crypto.randomUUID()
    },
    restore,
    snapshot(id, revision, content) {
      return {
        id,
        revision,
        content,
        mutationId: mutation || sending,
        previousMutationId: sending || previous,
        dirty: Boolean(mutation || sending),
        updatedAt: Date.now(),
      }
    },
    send(id, revision, content) {
      // Vue's deep proxy may be changed while the credential is being read.
      const copy = JSON.parse(JSON.stringify(content))
      sending = mutation
      mutation = undefined
      return { id, revision, mutationId: sending, previousMutationId: previous, content: copy }
    },
    acknowledge() {
      sending = previous = undefined
    },
    retry() {
      mutation ??= sending
      previous ??= sending
      sending = undefined
    },
  }
}
