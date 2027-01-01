import { z } from 'zod'
import { BLOCK_NODE_KINDS, CIRCUIT_SYMBOL_KINDS } from './symbolCatalog'

/**
 * Forbidden pixel-positioning props on declarative components.
 * Layout iron law: models must never control pixel coordinates on native catalog components.
 */
export const FORBIDDEN_DECLARATIVE_PROPS = new Set([
  'x',
  'y',
  'left',
  'top',
  'right',
  'bottom',
  'position',
  'style',
  'className',
  'transform'
])

export const FlowchartNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['start', 'process', 'decision', 'io', 'end']).optional().default('process'),
  sublabel: z.string().optional()
})

export const FlowchartEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional()
})

export const FlowchartPropsSchema = z.object({
  title: z.string().optional(),
  direction: z.enum(['TB', 'LR']).optional().default('TB'),
  nodes: z.array(FlowchartNodeSchema).min(1),
  edges: z.array(FlowchartEdgeSchema).optional().default([])
})

export const CompareColumnSchema = z.object({
  title: z.string().min(1),
  badge: z.string().optional(),
  summary: z.string().optional(),
  points: z.array(z.string()).optional().default([]),
  formula: z.string().optional()
})

export const ComparePanelPropsSchema = z.object({
  title: z.string().optional(),
  columns: z.array(CompareColumnSchema).min(2).max(4)
})

export const DataTablePropsSchema = z.object({
  title: z.string().optional(),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.array(z.union([z.string(), z.number()]))).min(1)
})

export const TimelineItemSchema = z.object({
  step: z.string().optional(),
  title: z.string().min(1),
  description: z.string().min(1),
  tag: z.string().optional()
})

export const TimelinePropsSchema = z.object({
  title: z.string().optional(),
  items: z.array(TimelineItemSchema).min(1)
})

export const SliderPropsSchema = z.object({
  stateKey: z.string().min(1),
  label: z.string().min(1),
  min: z.number().finite(),
  max: z.number().finite(),
  step: z.number().positive().optional(),
  unit: z.string().optional().default(''),
  decimals: z.number().int().min(0).max(6).optional(),
  description: z.string().optional()
})

export const TogglePropsSchema = z.object({
  stateKey: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional()
})

export const SegmentedOptionSchema = z.object({
  label: z.string().min(1),
  value: z.union([z.string(), z.number()])
})

export const SegmentedControlPropsSchema = z.object({
  stateKey: z.string().min(1),
  label: z.string().min(1),
  options: z.array(SegmentedOptionSchema).min(2)
})

export const MetricItemSchema = z.object({
  label: z.string().min(1),
  value: z.union([z.string(), z.number()]).optional(),
  expr: z.string().optional(),
  unit: z.string().optional().default(''),
  decimals: z.number().int().min(0).max(6).optional(),
  note: z.string().optional()
})

export const MetricGridPropsSchema = z.object({
  title: z.string().optional(),
  columns: z.number().int().min(1).max(4).optional().default(3),
  items: z.array(MetricItemSchema).min(1)
})

export const WaveformSeriesSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(1),
  expr: z.string().min(1),
  color: z.string().optional(),
  dashed: z.boolean().optional(),
  strokeWidth: z.number().positive().optional()
})

export const WaveformMarkerSchema = z.object({
  label: z.string().min(1),
  xExpr: z.string().min(1),
  color: z.string().optional()
})

export const WaveformAnnotationSchema = z.object({
  label: z.string().min(1),
  xExpr: z.string().min(1),
  yExpr: z.string().optional(),
  seriesIndex: z.number().int().min(0).optional(),
  color: z.string().optional()
})

export const WaveformChartPropsSchema = z.object({
  title: z.string().optional(),
  subtitle: z.string().optional(),
  xLabel: z.string().min(1),
  yLabel: z.string().min(1),
  xDomain: z.tuple([z.number().finite(), z.number().finite()]),
  yDomain: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  xScale: z.enum(['linear', 'log']).optional().default('linear'),
  samples: z.number().int().min(40).max(400).optional().default(160),
  series: z.array(WaveformSeriesSchema).min(1),
  markers: z.array(WaveformMarkerSchema).optional().default([]),
  annotations: z.array(WaveformAnnotationSchema).optional().default([])
})

export const CalloutPropsSchema = z.object({
  title: z.string().optional(),
  tone: z.enum(['neutral', 'info', 'warn']).optional().default('neutral'),
  body: z.string().optional()
})

export const FormulaBlockPropsSchema = z.object({
  title: z.string().optional(),
  latex: z.string().min(1),
  note: z.string().optional()
})

export const QuizOptionSchema = z.object({
  id: z.string().optional(),
  text: z.string().min(1)
})

export const QuizPropsSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.union([z.string(), QuizOptionSchema])).min(2),
  answerIndex: z.number().int().min(0),
  explanation: z.string().optional()
})

export const TabsPropsSchema = z.object({
  tabs: z
    .array(
      z.object({
        label: z.string().min(1),
        content: z.string().min(1)
      })
    )
    .min(1)
})

export const StackPropsSchema = z.object({
  title: z.string().optional(),
  gap: z.enum(['sm', 'md', 'lg']).optional().default('md'),
  direction: z.enum(['vertical', 'horizontal']).optional().default('vertical')
})

export const GridPropsSchema = z.object({
  title: z.string().optional(),
  columns: z.number().int().min(1).max(4).optional().default(2),
  gap: z.enum(['sm', 'md', 'lg']).optional().default('md')
})

export const HtmlViewPropsSchema = z.object({
  title: z.string().optional(),
  height: z.number().int().min(120).max(900).optional().default(300),
  html: z.string().optional()
})

export const SvgViewPropsSchema = z.object({
  title: z.string().optional(),
  height: z.number().int().min(120).max(900).optional().default(280),
  viewBox: z.string().optional(),
  svg: z.string().optional()
})

/**
 * SearchImage: model outputs ONLY query intent (never a URL).
 * Real image URLs, thumbnails, and source links are resolved by the main process.
 */
export const SearchImagePropsSchema = z.object({
  query: z.string().min(1),
  caption: z.string().optional(),
  alt: z.string().optional()
})

const RawCircuitElementSchema = z.object({
  kind: z.enum(CIRCUIT_SYMBOL_KINDS),
  from: z.tuple([z.number().finite(), z.number().finite()]),
  to: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  points: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(2).optional(),
  label: z.string().optional(),
  value: z.string().optional(),
  labelPos: z.enum(['top', 'bottom', 'left', 'right']).optional(),
  inverted: z.boolean().optional(),
  flip: z.boolean().optional(),
  closed: z.boolean().optional(),
  dashed: z.boolean().optional(),
  core: z.boolean().optional(),
  orientation: z.enum(['h', 'v']).optional()
})

export const CircuitElementSchema = z.preprocess((val) => {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const obj = { ...(val as Record<string, unknown>) }
    if (!obj.from && obj.at) {
      obj.from = obj.at
    }
    if (!obj.from && Array.isArray(obj.points) && obj.points.length > 0) {
      obj.from = obj.points[0]
    }
    return obj
  }
  return val
}, RawCircuitElementSchema)

export const CircuitDiagramPropsSchema = z.object({
  title: z.string().optional(),
  subtitle: z.string().optional(),
  cols: z.number().int().min(2).max(16).optional().default(5),
  rows: z.number().int().min(2).max(12).optional().default(3),
  symbolStyle: z.enum(['iec', 'ieee']).optional().default('iec'),
  mergeGrounds: z.boolean().optional().default(true),
  elements: z.array(CircuitElementSchema).min(1)
})

const BLOCK_NODE_TYPES = BLOCK_NODE_KINDS.filter((k) => k !== 'group') as [
  Exclude<(typeof BLOCK_NODE_KINDS)[number], 'group'>,
  ...Exclude<(typeof BLOCK_NODE_KINDS)[number], 'group'>[]
]

export const BlockDiagramNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().optional().default(''),
  sublabel: z.string().optional(),
  type: z.enum(BLOCK_NODE_TYPES).optional().default('block'),
  signs: z.string().optional()
})

export const BlockDiagramEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
  feedback: z.boolean().optional(),
  dashed: z.boolean().optional()
})

export const BlockDiagramGroupSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(1),
  nodes: z.array(z.string().min(1)).min(1)
})

export const BlockDiagramPropsSchema = z.object({
  title: z.string().optional(),
  subtitle: z.string().optional(),
  direction: z.enum(['LR', 'TB']).optional().default('LR'),
  nodes: z.array(BlockDiagramNodeSchema).min(1),
  edges: z.array(BlockDiagramEdgeSchema).optional().default([]),
  groups: z.array(BlockDiagramGroupSchema).optional().default([])
})

export const SymbolTableEntrySchema = z.object({
  symbolId: z.enum(CIRCUIT_SYMBOL_KINDS).optional(),
  latex: z.string().optional(),
  symbol: z.string().optional(),
  name: z.string().min(1),
  meaning: z.string().min(1),
  unit: z.string().optional()
})

export const SymbolTablePropsSchema = z.object({
  title: z.string().optional(),
  preset: z.enum(['circuit', 'feedback', 'greek', 'math', 'logic', 'units']).optional(),
  columns: z.number().int().min(1).max(3).optional().default(2),
  items: z.array(SymbolTableEntrySchema).optional().default([])
})

export const TruthTablePropsSchema = z.object({
  title: z.string().optional(),
  inputs: z.array(z.string().min(1)).min(1),
  outputs: z.array(z.string().min(1)).min(1),
  rows: z.array(z.array(z.union([z.string(), z.number()]))).min(1),
  expression: z.string().optional(),
  note: z.string().optional()
})

export const COMPONENT_SCHEMAS = {
  Flowchart: FlowchartPropsSchema,
  CircuitDiagram: CircuitDiagramPropsSchema,
  BlockDiagram: BlockDiagramPropsSchema,
  SymbolTable: SymbolTablePropsSchema,
  TruthTable: TruthTablePropsSchema,
  ComparePanel: ComparePanelPropsSchema,
  DataTable: DataTablePropsSchema,
  Timeline: TimelinePropsSchema,
  Slider: SliderPropsSchema,
  Toggle: TogglePropsSchema,
  SegmentedControl: SegmentedControlPropsSchema,
  MetricGrid: MetricGridPropsSchema,
  WaveformChart: WaveformChartPropsSchema,
  Callout: CalloutPropsSchema,
  FormulaBlock: FormulaBlockPropsSchema,
  Quiz: QuizPropsSchema,
  Tabs: TabsPropsSchema,
  Stack: StackPropsSchema,
  Grid: GridPropsSchema,
  SearchImage: SearchImagePropsSchema,
  HtmlView: HtmlViewPropsSchema,
  SvgView: SvgViewPropsSchema
} as const

export type ComponentName = keyof typeof COMPONENT_SCHEMAS

export const CONTAINER_COMPONENTS = new Set<string>(['Stack', 'Grid', 'Callout'])
export const ESCAPE_HATCH_COMPONENTS = new Set<string>(['HtmlView', 'SvgView'])
export const SELF_CLOSING_OR_LEAF_COMPONENTS = new Set<string>([
  'Flowchart',
  'CircuitDiagram',
  'BlockDiagram',
  'SymbolTable',
  'TruthTable',
  'ComparePanel',
  'DataTable',
  'Timeline',
  'Slider',
  'Toggle',
  'SegmentedControl',
  'MetricGrid',
  'WaveformChart',
  'FormulaBlock',
  'Quiz',
  'Tabs',
  'SearchImage'
])

export function isKnownComponent(name: string): name is ComponentName {
  return name in COMPONENT_SCHEMAS
}
