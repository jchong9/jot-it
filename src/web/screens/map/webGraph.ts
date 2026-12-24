import cytoscape, { type Core, type ElementDefinition } from 'cytoscape'
import { arrangeWeb } from '../../../core/study/layout.ts'
import type { Connection, MapConcept } from '../../../core/study/map.ts'
import type { Standing } from '../../../core/study/practice.ts'

const FAMILY = 'Atkinson Hyperlegible Next Variable, sans-serif'
/** The drawing can't use the stylesheet's names for colors, so look up what they are now. */
function colorsOf(container: HTMLElement) {
  const probe = container.appendChild(document.createElement('span'))
  const color = (name: string) => { probe.style.color = `var(--${name})`; return getComputedStyle(probe).color }
  const all = { ink: color('ink'), paper: color('paper'), blue: color('blue'), green: color('green'), orange: color('orange'), missed: color('missed'), soft: color('soft'), pen: color('pen'), onPen: color('on-pen'), join: color('join'), faint: color('faint') }
  probe.remove()
  return all
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Breaks a name over lines, and says how big its box must be. */
function measure(name: string, size: number) {
  const pen = document.createElement('canvas').getContext('2d')!
  pen.font = `650 ${size}px ${FAMILY}`
  const lines: string[] = []
  for (const word of name.split(/\s+/)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word
    if (lines.length && pen.measureText(longer).width <= 150) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return {
    label: lines.join('\n'),
    width: Math.ceil(Math.max(...lines.map((l) => pen.measureText(l).width))) + 18,
    height: Math.ceil(lines.length * size * 1.2) + 12,
  }
}

/** Draws concepts and their connections. The same notes always give the same picture. */
export function drawWeb(container: HTMLElement, concepts: MapConcept[], connections: Connection[], onSelect: (key: string | null) => void): Core {
  const is = colorsOf(container)
  const degree = (key: string) => connections.filter((c) => c.a === key || c.b === key).length
  const boxes = concepts.map((c) => {
    const size = 15 + Math.min(9, Math.max(0, degree(c.key) - 1) * 1.8) // well-connected ideas stand out
    return { size, ...measure(c.name, size) }
  })
  const index = new Map(concepts.map((c, i) => [c.key, i]))
  const at = arrangeWeb(
    boxes.map((b) => ({ w: b.width, h: b.height })), connections.map((c) => [index.get(c.a)!, index.get(c.b)!]),
    container.clientWidth / Math.max(1, container.clientHeight),
  )
  const nodes: ElementDefinition[] = concepts.map((c, i) => ({
    data: { id: c.key, ...boxes[i] }, classes: c.meanings.length ? '' : 'undefined', position: at[i]!,
  }))
  const cy = cytoscape({
    container,
    elements: [...nodes, ...connections.map((c) => ({ data: { id: `${c.a}\n${c.b}`, source: c.a, target: c.b }, classes: c.kind }))],
    minZoom: 0.15, maxZoom: 2.5, boxSelectionEnabled: false, autounselectify: true,
    style: [
      { selector: 'node', style: {
        shape: 'round-rectangle', width: 'data(width)', height: 'data(height)', label: 'data(label)', 'text-wrap': 'wrap',
        'text-valign': 'center', 'text-halign': 'center', 'font-family': FAMILY, 'font-size': 'data(size)', 'font-weight': 600, 'line-height': 1.2,
        color: is.ink, 'background-color': is.blue, 'overlay-opacity': 0 } },
      { selector: 'node.got', style: { 'background-color': is.green } },
      { selector: 'node.some', style: {
        'background-fill': 'linear-gradient', 'background-gradient-direction': 'to-right',
        'background-gradient-stop-colors': [is.green, is.green, is.blue, is.blue], 'background-gradient-stop-positions': [0, 50, 50, 100] } },
      { selector: 'node.missed', style: { 'background-color': is.orange, 'border-width': 2, 'border-color': is.missed } },
      { selector: 'node.undefined', style: { 'background-color': is.paper, 'border-width': 1.5, 'border-style': 'dashed', 'border-color': is.soft } },
      { selector: 'edge', style: { width: 2, 'line-color': is.join, 'curve-style': 'straight', 'overlay-opacity': 0, events: 'no' } },
      { selector: 'edge.mentioned', style: { width: 1.5, 'line-style': 'dashed', 'line-color': is.faint } },
      { selector: '.dim', style: { opacity: 0.22 } },
      { selector: 'edge.near', style: { 'line-color': is.pen } },
      { selector: 'edge.step', style: { width: 4 } },
      { selector: 'node.chosen', style: { 'background-fill': 'solid', 'background-color': is.pen, color: is.onPen, 'border-width': 0 } },
    ],
    layout: { name: 'preset' },
  })
  cy.on('tap', (e) => onSelect(e.target === cy ? null : e.target.isNode() ? e.target.id() : null))
  cy.on('mouseover', 'node', () => { container.style.cursor = 'pointer' })
  cy.on('mouseout', 'node', () => { container.style.cursor = '' })
  return cy
}

/** Shows everything, without blowing up a small web. `below` is how much is covered at the bottom. */
export function fitWeb(cy: Core, only = cy.elements() as cytoscape.CollectionReturnValue, animate = true, below = 0) {
  if (!cy.width() || only.empty()) return
  const box = only.boundingBox()
  const zoom = Math.max(cy.minZoom(), Math.min(1.15, (cy.width() - 48) / box.w, (cy.height() - below - 48) / box.h))
  move(cy, zoom, { x: (box.x1 + box.x2) / 2, y: (box.y1 + box.y2) / 2 + below / 2 / zoom }, animate)
}

/** The first look: everything if it can be read, otherwise around the best-connected concept. */
export function openWeb(cy: Core) {
  fitWeb(cy, undefined, false)
  if (cy.zoom() >= 0.6 || !cy.width()) return
  const hub = cy.nodes().max((n) => (n as cytoscape.NodeSingular).degree(false)).ele as cytoscape.NodeSingular
  move(cy, 0.75, hub.position(), false)
}

export function zoomWeb(cy: Core, by: number) {
  const { x1, x2, y1, y2 } = cy.extent()
  move(cy, Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * by)), { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, true)
}

function move(cy: Core, zoom: number, center: { x: number; y: number }, animate: boolean) {
  const view = { zoom, pan: { x: cy.width() / 2 - center.x * zoom, y: cy.height() / 2 - center.y * zoom } }
  cy.stop()
  if (animate && !calm()) cy.animate({ ...view, duration: 220, easing: 'ease-out' })
  else cy.viewport(view)
}

/** What to bring out: the concepts looked for, the chosen one with its neighbors, or two being related. */
export interface Focus {
  found: Set<string> | null
  chosen: string | null
  /** The concepts picked so far to be related. */
  ends: string[]
  /** Every concept from one end to the other, in order. */
  chain: string[] | null
}

/** Brings out what is in focus. A chain appears one step at a time; call the result to stop that. */
export function focusWeb(cy: Core, { found, chosen, ends, chain }: Focus, animate = true): () => void {
  const timers: ReturnType<typeof setTimeout>[] = []
  cy.batch(() => {
    cy.elements().removeClass('dim near step chosen')
    const node = found || chosen === null ? null : cy.getElementById(chosen)
    if (!found && chain) {
      cy.elements().addClass('dim')
      const wait = animate && !calm() ? Math.min(260, 1500 / chain.length) : 0
      chain.forEach((key, i) => {
        const show = () => cy.batch(() => {
          const here = cy.getElementById(key)
          here.removeClass('dim')
          if (i === 0 || i === chain.length - 1) here.addClass('chosen')
          if (i > 0) here.edgesWith(cy.getElementById(chain[i - 1]!)).removeClass('dim').addClass('near step')
        })
        if (wait) timers.push(setTimeout(show, i * wait))
        else show()
      })
    } else if (!found && ends.length) {
      for (const key of ends) cy.getElementById(key).addClass('chosen')
    } else if (node?.nonempty()) {
      const near = node.closedNeighborhood()
      cy.elements().not(near).addClass('dim')
      near.edges().addClass('near')
      node.addClass('chosen')
    } else if (found) cy.elements().filter((e) => e.isEdge() || !found.has(e.id())).addClass('dim')
  })
  return () => timers.forEach(clearTimeout)
}

/** Colors concepts by how practice went, without drawing them again. */
export function colorWeb(cy: Core, standing: (key: string) => Standing) {
  cy.batch(() => cy.nodes().forEach((n) => { n.removeClass('got some missed').addClass(standing(n.id())) }))
}

/** Makes sure a chosen concept can be read. */
export function centerWeb(cy: Core, key: string, animate = true) {
  const node = cy.getElementById(key)
  if (node.empty() || !cy.width()) return
  move(cy, Math.max(0.85, cy.zoom()), node.position(), animate)
}
