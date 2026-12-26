// A different actor has a different set of neighbours and bounds.
export function graphView() {
  return {
    camera: {},
    selectLine(line) {
      this.line = line
    },
    focus(id) {
      this.actor = id
      this.line = null
      this.camera = {}
    },
  }
}
export function worldView() {
  const map = {
    open(drawing) {
      const first = this.lastOpened !== drawing
      this.lastOpened = drawing
      return first
    },
  }
  return { map, graph: graphView(), positions: {} }
}
