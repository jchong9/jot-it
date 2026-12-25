import { type RefObject, useLayoutEffect, useRef } from 'react'

/**
 * Opening one course closes another, which would make the list jump. This keeps the open one in view
 * and slides every row from where it was. Call what it returns just before changing `shown`.
 */
export function useSlide(list: RefObject<HTMLElement | null>, shown: string | null) {
  const before = useRef<Map<Element, number> | null>(null)
  useLayoutEffect(() => {
    const course = list.current?.querySelector('.course[aria-expanded="true"]')
    course?.parentElement!.scrollIntoView({ block: 'nearest' })
    course?.scrollIntoView({ block: 'nearest' })
    if (before.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timing = { duration: 180, easing: 'ease-out' }
      for (const [row, top] of before.current) {
        const by = top - row.getBoundingClientRect().top
        if (by) row.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], timing)
      }
      list.current?.querySelector('.inside')?.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    }
    before.current = null
  }, [shown])
  return () => {
    const rows = [...list.current!.querySelectorAll('.courses > li, .new-course')]
    before.current = new Map(rows.map((row) => [row, row.getBoundingClientRect().top]))
  }
}
