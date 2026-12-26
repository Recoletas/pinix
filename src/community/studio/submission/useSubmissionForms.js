import { watch } from 'vue'
import { useDraftPictures } from './useDraftPictures'
import { useVisualJobs } from '../art/useVisualJobs'
import { useDraftReferences } from './useDraftReferences'
import { notice } from '../../shell/runtime/navigation'
import { reviewSubmission } from '../../../services/community/submission'

export function useSubmissionForms(writing, panel) {
  const { content: draft, ready, isOriginal, status, initialIntent } = writing
  const studio = useVisualJobs(writing)
  const references = useDraftReferences(draft, ready, isOriginal)
  const { origin, context, errorContext, actor, isStory } = references
  const pictures = useDraftPictures(writing, panel, studio)
  const { uploading, stalePicture, openMedia, openStudio } = pictures
  function preview() {
    const result = reviewSubmission(draft.value, {
      stalePicture: stalePicture.value,
      uploading: uploading.value,
      missingOrigin: origin.value && !context.value,
      issue: errorContext.value,
      actor: actor.value,
      story: isStory.value,
    })
    if (result.title) draft.value.title = result.title
    if (result.message) notice(result.message)
    if (result.panel) panel.value = result.panel
  }
  let intentApplied = false
  watch(
    [ready, () => context.value],
    ([isReady, ctx]) => {
      if (!isReady || intentApplied) return
      if (origin.value && !ctx) return
      intentApplied = true
      if (initialIntent.intent === 'upload') {
        openMedia()
        return
      }
      if (initialIntent.intent === 'draw') {
        openStudio('draw')
        return
      }
      if (!status.value && !draft.value.id && isStory.value && draft.value.mode !== 'free')
        panel.value = 'reference'
    },
    { immediate: true },
  )
  return { studio, references, pictures, preview }
}
