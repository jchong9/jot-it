import { EditorView } from '@codemirror/view'
import { type RefObject, useEffect } from 'react'

/** A phone's keyboard covers the page instead of resizing it, so this fits the app to what is visible. */
export function useVisibleHeight(view: RefObject<EditorView | null>) {
  useEffect(() => {
    const visible = window.visualViewport
    if (!visible) return
    const fit = () => {
      if (visible.scale > 1.01) return // zoomed in, not a keyboard
      const { style } = document.documentElement
      style.setProperty('--view-height', `${visible.height}px`)
      style.setProperty('--view-top', `${visible.offsetTop}px`)
      const v = view.current
      if (v?.hasFocus) v.dispatch({ effects: EditorView.scrollIntoView(v.state.selection.main.head, { yMargin: 24 }) })
    }
    visible.addEventListener('resize', fit)
    visible.addEventListener('scroll', fit)
    return () => {
      visible.removeEventListener('resize', fit)
      visible.removeEventListener('scroll', fit)
    }
  }, [])
}
