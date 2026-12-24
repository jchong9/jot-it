/** Arranges boxes joined by lines, compactly and always the same way. `aspect` is width / height of the space. */
export function arrangeWeb(boxes: { w: number; h: number }[], lines: [number, number][], aspect = 1.6): { x: number; y: number }[] {
  const n = boxes.length
  if (!n) return []
  // Names are wide, so the picture is worked out squeezed and then stretched.
  const stretch = Math.sqrt(Math.max(0.6, Math.min(2.2, aspect)))
  const [sx, sy] = [stretch * 1.25, 1 / stretch]
  const near = 78
  const at = boxes.map((_, i) => {
    const angle = i * 2.399963 // spreads points evenly over a disc
    return { x: Math.cos(angle) * near * Math.sqrt(i + 0.5) * 0.7, y: Math.sin(angle) * near * Math.sqrt(i + 0.5) * 0.7 }
  })
  const rounds = 500
  for (let r = 0; r < rounds; r++) {
    const push = at.map((p) => ({ x: -p.x * 1.5, y: -p.y * 1.5 })) // keeps separate groups together
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = at[i]!.x - at[j]!.x
      const dy = at[i]!.y - at[j]!.y
      const d2 = Math.max(25, dx * dx + dy * dy)
      const f = (near * near) / d2
      push[i]!.x += dx * f; push[i]!.y += dy * f
      push[j]!.x -= dx * f; push[j]!.y -= dy * f
    }
    for (const [i, j] of lines) {
      const dx = at[i]!.x - at[j]!.x
      const dy = at[i]!.y - at[j]!.y
      const f = Math.hypot(dx, dy) / near * 1.6
      push[i]!.x -= dx * f; push[i]!.y -= dy * f
      push[j]!.x += dx * f; push[j]!.y += dy * f
    }
    const most = 40 * (1 - r / rounds) + 0.5
    at.forEach((p, i) => {
      const size = Math.hypot(push[i]!.x, push[i]!.y) || 1
      const step = Math.min(most, size * 0.1)
      p.x += (push[i]!.x / size) * step
      p.y += (push[i]!.y / size) * step
    })
  }
  const real = at.map((p) => ({ x: p.x * sx, y: p.y * sy }))
  separate(real, boxes)
  return real
}

/** Pushes apart boxes that still overlap. */
function separate(at: { x: number; y: number }[], boxes: { w: number; h: number }[]) {
  for (let round = 0; round < 300; round++) {
    let moved = false
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const [a, b] = [at[i]!, at[j]!]
      const x = (boxes[i]!.w + boxes[j]!.w) / 2 + 16 - Math.abs(a.x - b.x)
      const y = (boxes[i]!.h + boxes[j]!.h) / 2 + 16 - Math.abs(a.y - b.y)
      if (x <= 0.5 || y <= 0.5) continue
      moved = true
      const axis = x < y ? 'x' : 'y'
      const by = (Math.min(x, y) / 2) * (a[axis] <= b[axis] ? -1 : 1)
      a[axis] += by
      b[axis] -= by
    }
    if (!moved) return
  }
}
