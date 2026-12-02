import { Pause } from 'lucide-react'
import { Card } from './ui'
import type { GraphStructure, Workflow } from '../types'

const NODE_W = 170
const NODE_H = 40

const KNOWN_LAYOUT: Record<string, { x: number; y: number }> = {
  __start__: { x: 250, y: 40 },
  classify_email: { x: 250, y: 120 },
  mark_pending_approval: { x: 90, y: 210 },
  human_approval: { x: 90, y: 300 },
  generate_reply: { x: 330, y: 390 },
  send_email: { x: 330, y: 470 },
  __end__: { x: 250, y: 550 },
}

type NodeState = 'paused' | 'next' | 'visited' | 'idle'

function layout(graph: GraphStructure) {
  const positions: Record<string, { x: number; y: number }> = {}
  let extra = 0
  for (const node of graph.nodes) {
    positions[node.id] = KNOWN_LAYOUT[node.id] ?? { x: 470, y: 120 + extra++ * 80 }
  }
  return positions
}

function label(id: string) {
  if (id === '__start__') return 'START'
  if (id === '__end__') return 'END'
  return id
}

interface Props {
  graph: GraphStructure
  workflow: Workflow | null
}

export function WorkflowGraph({ graph, workflow }: Props) {
  const positions = layout(graph)
  const visited = new Set(workflow?.visited_nodes ?? [])
  const paused = new Set(workflow?.paused_at ?? [])
  const next = new Set(workflow?.next ?? [])

  // visited_nodes is in execution order, so the path actually taken is each node followed by the next one
  // (plus the node it is paused at / about to run). Only those edges are highlighted; a branch whose
  // endpoints were both visited by other routes (e.g. classify_email -> __end__) stays grey.
  const path = [...(workflow?.visited_nodes ?? [])]
  for (const id of [...(workflow?.paused_at ?? []), ...(workflow?.next ?? [])]) {
    if (!path.includes(id)) path.push(id)
  }
  const takenEdges = new Set(path.slice(1).map((target, i) => `${path[i]}->${target}`))

  const stateOf = (id: string): NodeState => {
    if (paused.has(id)) return 'paused'
    if (next.has(id)) return 'next'
    if (visited.has(id)) return 'visited'
    return 'idle'
  }

  const height = Math.max(...Object.values(positions).map((p) => p.y)) + NODE_H + 10
  const width = Math.max(560, Math.max(...Object.values(positions).map((p) => p.x)) + NODE_W / 2 + 20)

  return (
    <Card
      title="Workflow graph"
      subtitle="Live view of where this thread is in the LangGraph state machine"
      actions={
        <div className="legend">
          <span className="legend-item node-visited">visited</span>
          <span className="legend-item node-paused">paused here</span>
          <span className="legend-item node-next">next</span>
          <span className="legend-item node-idle">not reached</span>
          <span className="legend-item legend-conditional">conditional</span>
        </div>
      }
    >
      <svg className="graph" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Workflow graph">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
          </marker>
        </defs>
        {graph.edges.map((edge) => {
          const from = positions[edge.source]
          const to = positions[edge.target]
          if (!from || !to) return null
          const taken = takenEdges.has(`${edge.source}->${edge.target}`)
          const y1 = from.y + NODE_H / 2
          const y2 = to.y - NODE_H / 2
          const midY = (y1 + y2) / 2
          const path =
            y2 > y1
              ? `M ${from.x} ${y1} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${y2}`
              : `M ${from.x + NODE_W / 2} ${from.y} C ${from.x + NODE_W} ${from.y}, ${to.x + NODE_W} ${to.y}, ${to.x + NODE_W / 2} ${to.y}`
          return (
            <path
              key={`${edge.source}->${edge.target}`}
              d={path}
              className={`edge${taken ? ' edge-taken' : ''}`}
              strokeDasharray={edge.conditional ? '6 4' : undefined}
              markerEnd="url(#arrow)"
            />
          )
        })}
        {graph.nodes.map((node) => {
          const pos = positions[node.id]
          const state = stateOf(node.id)
          return (
            <g key={node.id} className={`node node-${state}`} transform={`translate(${pos.x - NODE_W / 2}, ${pos.y - NODE_H / 2})`}>
              <rect width={NODE_W} height={NODE_H} rx={node.id.startsWith('__') ? NODE_H / 2 : 8} />
              <text x={NODE_W / 2} y={NODE_H / 2} dominantBaseline="middle" textAnchor="middle">
                {state === 'paused' ? <Pause size={11} className="inline-icon" /> : null}
                {label(node.id)}
              </text>
            </g>
          )
        })}
      </svg>
    </Card>
  )
}
