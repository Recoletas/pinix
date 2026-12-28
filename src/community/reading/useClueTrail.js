import { ref, watch } from 'vue'

// Owned by one open book sheet. No route state or position is written to
// the library when the reader visits a person, a map or a quotation.
function leaf() {
  return {
    map: {},
    chooseCenter(id) {
      this.center = id
      this.pin = ''
      this.map = {}
    },
    focusPin(id) { this.pin = id },
    setChapter(id) {
      this.chapter = id
      this.choosePerson('')
    },
    scrollChapters(left) { this.left = left },
    choosePerson(id) {
      this.person = id
      this.expanded = false
      this.choosePlace('')
    },
    expandPlaces() { this.expanded = !this.expanded },
    choosePlace(id) {
      this.place = id
      this.index = 0
    },
    showPassage(index) { this.index = index },
  }
}

export function useClueTrail(content, term, section, loading, open) {
  const memory = ref(leaf())
  const trail = []
  function reset(restore) {
    if (!restore) trail.length = 0
    memory.value = restore || leaf()
  }
  function back(index = trail.length - 1) {
    if (index < 0) return false
    const [entry] = trail.splice(index)
    open(entry.name, '', entry.memory)
    return true
  }
  function follow(name) {
    if (name === term.value || back(trail.findIndex((entry) => entry.name === name))) return
    memory.value.top = content.value.parentElement.scrollTop
    trail.push({ name: term.value, memory: memory.value })
    open(name, '', leaf())
  }
  watch([section, memory, loading], () => {
    if (content.value && !loading.value)
      content.value.parentElement.scrollTop = section.value ? 0 : memory.value.top || 0
  }, { flush: 'post' })
  return { memory, follow, reset, back }
}
