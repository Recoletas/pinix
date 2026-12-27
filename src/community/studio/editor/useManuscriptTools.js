import { computed, ref, shallowRef, nextTick, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { keyFor, library } from '../../../services/writing/privateLibrary'
import { notice } from '../../shell/runtime/navigation'
import { chapterLabel, locationFor, nextChapterTitle } from '../public/locations'
import { trialEdit } from '../assistant/trialText'

export function useManuscriptTools(manuscript, focused) {
  const router = useRouter()
  const {
    bookId, chapterId, isNote, entry, text, title, photos, input, composing, insertNote,
    rename, replaceText, selectSource, flush, updatePhotos,
  } = manuscript
  const tool = ref(null)
  const selection = shallowRef(null)
  const panel = ref(''),
    draftTitle = ref(''),
    loading = ref(false),
    problem = ref('')
  const heads = shallowRef([]),
    resumeTyping = ref(false)
  const book = computed(() => heads.value.find((h) => h.kind === 'book' && h.id === bookId))
  const chapters = computed(() => {
    const byId = new Map(
      heads.value.filter((h) => h.kind === 'chapter' && h.bookId === bookId).map((h) => [h.id, h]),
    )
    return book.value?.chapterIds.map((id) => byId.get(id)).filter(Boolean) || []
  })
  const volume = shallowRef()
  const heading = computed(() =>
    chapterLabel(title.value, (volume.value?.chapterIds.indexOf(chapterId) ?? -1) + 1),
  )
  const panelTitle = computed(
    () =>
      ({
        chapters: book.value?.title || '章节',
        find: '查找正文',
        type: '正文排版',
        rename: '修改章名',
        new: '新建章节',
        notes: tool.value?.title || '速记',
        collect: tool.value?.title || '收为设定',
        more: isNote ? '速记' : '本章',
        pictures: tool.value?.title || '私密参考图',
        world: tool.value?.title || '本书设定',
      })[panel.value],
  )
  const pictureMode = ref('pictures')
  function openPictures() {
    pictureMode.value = 'pictures'
    return show('pictures')
  }

  function saveNow() {
    close()
    return flush()
  }

  async function close() {
    if (panel.value === 'pictures' && tool.value?.flush && !(await tool.value.flush())) return
    if (panel.value === 'notes' && tool.value && !(await tool.value.commit())) return
    panel.value = ''
    problem.value = ''
  }
  async function jump({ chapter, match, fromAssistant,turnId }) {
    const { start, end, revision } = match
    if (chapter.key !== entry.value.key) {
      if (fromAssistant && turnId) window.history.replaceState({...window.history.state,writingTool:{turnId}},'')
      const issue = await router[fromAssistant ? 'push' : 'replace']({
        path: locationFor(chapter),
        state: { fromAssistant:!!fromAssistant, passage: { start, end, revision, key: chapter.key } },
      })
      if (issue) return
      close()
      return
    }
    if (text.value !== chapter.value.content) throw Error('正文已改动，请重新核对。')
    resumeTyping.value = true
    close()
    await nextTick()
    selectSource(match)
  }
  onMounted(() => {
    if (!isNote) {
      library.read(keyFor('book', bookId)).then(
        (row) => {
          volume.value = row.value
        },
        (e) => notice(e.message),
      )
    }
  })
  async function show(name) {
    if (loading.value || composing.value) return
    if (!panel.value) resumeTyping.value = name === 'type' && focused.value
    loading.value = true
    try {
      const el = input.value
      selection.value = { start: el.selectionStart, end: el.selectionEnd }
      if (!(await flush())) return
      if (name === 'chapters' || (name === 'more' && !isNote)) heads.value = await library.list()
      if (name === 'new') draftTitle.value = nextChapterTitle(chapters.value)
      if (name === 'rename') draftTitle.value = title.value
      problem.value = ''
      panel.value = name
    } catch (e) {
      notice(e.message)
    } finally {
      loading.value = false
    }
  }

  async function submitTitle() {
    if (loading.value || !draftTitle.value.trim()) return
    loading.value = true
    try {
      if (panel.value === 'new') {
        const next = await library.append(bookId, draftTitle.value)
        await router.replace({ path: locationFor(next), query: { new: '1' } })
      } else if (!(await rename(draftTitle.value))) {
        problem.value = manuscript.error.value
        return
      }
      close()
    } catch (e) {
      if (e.committed?.kind === 'chapter') {
        await router.replace(locationFor(e.committed))
        return
      }
      problem.value = e.message
    } finally {
      loading.value = false
    }
  }

  async function addNote(note, withPhotos) {
    if (loading.value) return
    loading.value = true
    try {
      const extra = withPhotos
        ? note.photos.filter((p) => !photos.value.some((item) => item.hash === p.hash))
        : []
      if (!extra.length && !note.value.content) {
        problem.value = '这条速记只有图片，当前没有可插入的内容。'
        return
      }
      resumeTyping.value = true
      await close()
      await nextTick()
      input.value.setSelectionRange(selection.value.start, selection.value.end)
      if (note.value.content) insertNote(note)
      if (extra.length) await updatePhotos((list) => ({ photos: list.concat(extra) }))
    } catch (e) {
      notice(e.message)
    } finally {
      loading.value = false
    }
  }

  function matches() {
    const el = input.value
    const { start, end } = selection.value
    return (
      panel.value === 'pictures' &&
      el &&
      !composing.value &&
      el.value === entry.value.value.content &&
      el.selectionStart === start &&
      el.selectionEnd === end
    )
  }
  async function applyTrial(item) {
    const el = input.value
    const { start, end, replacement } = trialEdit({ ...item, value: item.text })
    if (el.value.slice(start, end) === replacement) throw Error('这次试写与原文相同。')
    el.focus({ preventScroll: true })
    replaceText(start, end, replacement)
    resumeTyping.value = true
    if (!(await flush())) throw Error(manuscript.error.value || '正文尚未保存，请重试。')
    await close()
  }

  async function deleteChapter() {
    try {
      await showConfirmDialog({
        title: '删除本章',
        message: '同时移除本章独用的参考图。',
        confirmButtonText: '删除',
      })
    } catch {
      return
    }
    try {
      const row = entry.value
      await library.remove({ key: row.key, revision: row.value.revision })
    } catch (e) {
      if (!('committed' in e)) {
        problem.value = e.message
        return
      }
    }
    entry.value = null
    await router.replace('/writing')
  }
  return {
    tool, selection, panel, draftTitle, loading, problem, resumeTyping, chapters, volume, heading,
    panelTitle, pictureMode, openPictures, saveNow, close, jump, show, submitTitle, addNote, matches, applyTrial,
    deleteChapter,
  }
}
