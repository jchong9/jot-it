import katex from 'katex'
import 'katex/dist/katex.min.css'

/** Replaces $…$ inside an element's plain text with drawn formulas. */
export function drawMath(element: HTMLElement) {
  const parts = element.textContent!.split(/(\$(?!\s)[^$]+?(?<!\s)\$(?!\d))/)
  if (parts.length < 2) return
  element.replaceChildren(...parts.map((part, i) => {
    if (i % 2 === 0) return document.createTextNode(part)
    const span = document.createElement('span')
    katex.render(part.slice(1, -1), span, { throwOnError: false, strict: 'ignore' })
    return span
  }))
}
