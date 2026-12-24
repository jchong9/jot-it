import { type ReactNode, useEffect, useId, useState } from 'react'

/** Draws a Mermaid diagram. The library is only loaded once a note has one. */
export function Diagram({ source }: { source: string }) {
  const id = `diagram-${useId().replace(/\W/g, '')}`
  const [result, setResult] = useState<ReactNode>(<p className="hint">Drawing…</p>)
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const { default: mermaid } = await import('mermaid')
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: 'neutral', fontFamily: 'inherit' })
        const { svg } = await mermaid.render(id, source)
        if (!gone) setResult(<div className="diagram" role="img" aria-label="Diagram" dangerouslySetInnerHTML={{ __html: svg }} />)
      } catch (e) {
        if (!gone) setResult(<><p className="problem">This diagram has a mistake: {(e as Error).message.split('\n')[0]}</p><pre>{source}</pre></>)
      }
    })()
    return () => { gone = true }
  }, [id, source])
  return <div className="wide">{result}</div>
}
