import { type ComponentProps, useLayoutEffect, useRef, useState } from 'react'

/** Buttons in a row. Where they don't all fit, an arrow at the edge shows there are more and brings them in. */
export function ToolRow({ children, ...rest }: ComponentProps<'div'>) {
  const strip = useRef<HTMLDivElement>(null)
  const [before, setBefore] = useState(false)
  const [after, setAfter] = useState(false)

  const look = () => {
    const s = strip.current!
    setBefore(s.scrollLeft > 4)
    setAfter(s.scrollWidth - s.clientWidth - s.scrollLeft > 4)
  }
  useLayoutEffect(look)
  useLayoutEffect(() => {
    const watch = new ResizeObserver(look)
    watch.observe(strip.current!)
    return () => watch.disconnect()
  }, [])

  const move = (way: 1 | -1) => strip.current!.scrollBy({
    left: way * strip.current!.clientWidth * 0.7,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
  const arrow = (way: 1 | -1) => (
    <button type="button" className={way > 0 ? 'more after' : 'more before'} tabIndex={-1} aria-label={way > 0 ? 'More tools' : 'Previous tools'} onClick={() => move(way)}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={way > 0 ? 'M6 3l5 5-5 5' : 'M10 3L5 8l5 5'} /></svg>
    </button>
  )
  return (
    <div className="tool-row">
      <div {...rest} ref={strip} onScroll={look}>{children}</div>
      {before && arrow(-1)}
      {after && arrow(1)}
    </div>
  )
}
