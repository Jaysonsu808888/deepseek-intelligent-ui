import React from 'react'
import type { AstNode, CompiledDocument } from '@shared/ui-engine/streamingCompiler'
import { Flowchart, type FlowchartEdgeInput, type FlowchartNodeInput } from '@renderer/components/catalog/Flowchart'
import { CircuitDiagram, type CircuitElementInput } from '@renderer/components/catalog/CircuitDiagram'
import {
  BlockDiagram,
  type BlockEdgeInput,
  type BlockGroupInput,
  type BlockNodeInput
} from '@renderer/components/catalog/BlockDiagram'
import { SymbolTable } from '@renderer/components/catalog/SymbolTable'
import { TruthTable } from '@renderer/components/catalog/TruthTable'
import type { SymbolTableEntry, SymbolTablePreset } from '@shared/ui-engine/symbolCatalog'
import {
  WaveformChart,
  type WaveformAnnotationDef,
  type WaveformMarkerDef,
  type WaveformSeriesDef
} from '@renderer/components/catalog/WaveformChart'
import { ComparePanel, DataTable, type CompareColumn } from '@renderer/components/catalog/ComparePanel'
import { Timeline, type TimelineItem } from '@renderer/components/catalog/Timeline'
import {
  MetricGrid,
  SegmentedControlView,
  SliderControl,
  ToggleControl,
  type MetricItemDef
} from '@renderer/components/catalog/Controls'
import { Callout, FormulaBlock, MarkdownBlock, QuizCard, TabsCard } from '@renderer/components/catalog/RichBlocks'
import { SandboxView } from '@renderer/components/catalog/SandboxView'
import { SearchImage } from '@renderer/components/catalog/SearchImage'

interface RenderNodesProps {
  nodes: AstNode[]
  state: Record<string, unknown>
  computed: Record<string, unknown>
  isDark?: boolean
  isStreaming?: boolean
  oriQuestion?: string
  imageSearchEnabled?: boolean
  onSetState: (key: string, value: unknown) => void
}

export const DilNodeList: React.FC<RenderNodesProps> = ({
  nodes,
  state,
  computed,
  isDark = false,
  isStreaming = false,
  oriQuestion,
  imageSearchEnabled = true,
  onSetState
}) => {
  return (
    <>
      {nodes.map((node, idx) => {
        if (node.kind === 'markdown') {
          return <MarkdownBlock key={`md-${idx}`} text={node.text} />
        }

        if (node.kind === 'streaming-skeleton') {
          return (
            <div
              key={`sk-${idx}`}
              className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-4"
            >
              <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--ink-secondary)]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent-blue)]" />
                <span>正在流式构建 &lt;{node.name}&gt;...</span>
              </div>
              <div className="mt-3 space-y-2 animate-pulse">
                <div className="h-3 w-2/5 rounded bg-[var(--border-hairline)]" />
                <div className="h-16 w-full rounded-lg bg-[var(--border-hairline)]/65" />
              </div>
            </div>
          )
        }

        if (node.kind === 'html-sandbox') {
          return (
            <SandboxView
              key={`html-${idx}`}
              kind="html"
              title={node.title}
              initialHeight={node.height}
              code={node.code}
              state={state}
              computed={computed}
              isDark={isDark}
              isStreamingIncomplete={Boolean(isStreaming && node.autoClosed)}
              onSetState={onSetState}
            />
          )
        }

        if (node.kind === 'svg-sandbox') {
          return (
            <SandboxView
              key={`svg-${idx}`}
              kind="svg"
              title={node.title}
              initialHeight={node.height}
              viewBox={node.viewBox}
              code={node.code}
              state={state}
              computed={computed}
              isDark={isDark}
              isStreamingIncomplete={Boolean(isStreaming && node.autoClosed)}
              onSetState={onSetState}
            />
          )
        }

        const p = node.props
        switch (node.name) {
          case 'Flowchart':
            return (
              <Flowchart
                key={`fc-${idx}`}
                title={p.title as string | undefined}
                direction={(p.direction as 'TB' | 'LR') || 'TB'}
                nodes={p.nodes as FlowchartNodeInput[]}
                edges={(p.edges as FlowchartEdgeInput[]) || []}
              />
            )
          case 'CircuitDiagram':
            return (
              <CircuitDiagram
                key={`cd-${idx}`}
                title={p.title as string | undefined}
                subtitle={p.subtitle as string | undefined}
                cols={p.cols as number | undefined}
                rows={p.rows as number | undefined}
                symbolStyle={(p.symbolStyle as 'iec' | 'ieee') || 'iec'}
                mergeGrounds={p.mergeGrounds === undefined ? true : Boolean(p.mergeGrounds)}
                elements={p.elements as CircuitElementInput[]}
              />
            )
          case 'BlockDiagram':
            return (
              <BlockDiagram
                key={`bd-${idx}`}
                title={p.title as string | undefined}
                subtitle={p.subtitle as string | undefined}
                direction={(p.direction as 'LR' | 'TB') || 'LR'}
                nodes={p.nodes as BlockNodeInput[]}
                edges={(p.edges as BlockEdgeInput[]) || []}
                groups={(p.groups as BlockGroupInput[]) || []}
              />
            )
          case 'SymbolTable':
            return (
              <SymbolTable
                key={`stbl-${idx}`}
                title={p.title as string | undefined}
                preset={p.preset as SymbolTablePreset | undefined}
                columns={p.columns as number | undefined}
                items={p.items as SymbolTableEntry[] | undefined}
              />
            )
          case 'TruthTable':
            return (
              <TruthTable
                key={`tt-${idx}`}
                title={p.title as string | undefined}
                inputs={p.inputs as string[]}
                outputs={p.outputs as string[]}
                rows={p.rows as Array<Array<string | number>>}
                expression={p.expression as string | undefined}
                note={p.note as string | undefined}
              />
            )
          case 'ComparePanel':
            return (
              <ComparePanel
                key={`cmp-${idx}`}
                title={p.title as string | undefined}
                columns={p.columns as CompareColumn[]}
              />
            )
          case 'DataTable':
            return (
              <DataTable
                key={`tbl-${idx}`}
                title={p.title as string | undefined}
                columns={p.columns as string[]}
                rows={p.rows as Array<Array<string | number>>}
              />
            )
          case 'Timeline':
            return (
              <Timeline
                key={`tl-${idx}`}
                title={p.title as string | undefined}
                items={p.items as TimelineItem[]}
              />
            )
          case 'Slider':
            return (
              <SliderControl
                key={`sl-${p.stateKey}-${idx}`}
                stateKey={p.stateKey as string}
                label={p.label as string}
                min={p.min as number}
                max={p.max as number}
                step={p.step as number | undefined}
                unit={p.unit as string | undefined}
                decimals={p.decimals as number | undefined}
                description={p.description as string | undefined}
                state={state}
                onChange={(k, v) => onSetState(k, v)}
              />
            )
          case 'Toggle':
            return (
              <ToggleControl
                key={`tg-${p.stateKey}-${idx}`}
                stateKey={p.stateKey as string}
                label={p.label as string}
                description={p.description as string | undefined}
                state={state}
                onChange={(k, v) => onSetState(k, v)}
              />
            )
          case 'SegmentedControl':
            return (
              <SegmentedControlView
                key={`seg-${p.stateKey}-${idx}`}
                stateKey={p.stateKey as string}
                label={p.label as string}
                options={p.options as Array<{ label: string; value: string | number }>}
                state={state}
                onChange={(k, v) => onSetState(k, v)}
              />
            )
          case 'MetricGrid':
            return (
              <MetricGrid
                key={`mg-${idx}`}
                title={p.title as string | undefined}
                columns={p.columns as number | undefined}
                items={p.items as MetricItemDef[]}
                state={state}
                computed={computed}
              />
            )
          case 'WaveformChart':
            return (
              <WaveformChart
                key={`wf-${idx}`}
                title={p.title as string | undefined}
                subtitle={p.subtitle as string | undefined}
                xLabel={p.xLabel as string}
                yLabel={p.yLabel as string}
                xDomain={p.xDomain as [number, number]}
                yDomain={p.yDomain as [number, number] | undefined}
                xScale={(p.xScale as 'linear' | 'log') || 'linear'}
                samples={(p.samples as number) || 160}
                series={p.series as WaveformSeriesDef[]}
                markers={(p.markers as WaveformMarkerDef[]) || []}
                annotations={(p.annotations as WaveformAnnotationDef[]) || []}
                state={state}
                computed={computed}
                isDark={isDark}
              />
            )
          case 'SearchImage':
            return (
              <SearchImage
                key={`si-${idx}-${p.query}`}
                query={p.query as string}
                caption={p.caption as string | undefined}
                alt={p.alt as string | undefined}
                oriQuestion={oriQuestion}
                enabled={imageSearchEnabled}
                isStreamingTag={Boolean(isStreaming && node.autoClosed)}
              />
            )
          case 'Callout':
            return (
              <Callout
                key={`co-${idx}`}
                title={p.title as string | undefined}
                tone={(p.tone as 'neutral' | 'info' | 'warn') || 'neutral'}
                body={p.body as string | undefined}
              >
                {node.children && (
                  <DilNodeList
                    nodes={node.children}
                    state={state}
                    computed={computed}
                    isDark={isDark}
                    isStreaming={isStreaming}
                    oriQuestion={oriQuestion}
                    imageSearchEnabled={imageSearchEnabled}
                    onSetState={onSetState}
                  />
                )}
              </Callout>
            )
          case 'FormulaBlock':
            return (
              <FormulaBlock
                key={`fb-${idx}`}
                title={p.title as string | undefined}
                latex={p.latex as string}
                note={p.note as string | undefined}
              />
            )
          case 'Quiz':
            return (
              <QuizCard
                key={`qz-${idx}`}
                question={p.question as string}
                options={p.options as Array<string | { id?: string; text: string }>}
                answerIndex={p.answerIndex as number}
                explanation={p.explanation as string | undefined}
              />
            )
          case 'Tabs':
            return (
              <TabsCard
                key={`tb-${idx}`}
                tabs={p.tabs as Array<{ label: string; content: string }>}
              />
            )
          case 'Stack': {
            const gapClass = p.gap === 'sm' ? 'gap-2' : p.gap === 'lg' ? 'gap-4' : 'gap-3'
            const dirClass = p.direction === 'horizontal' ? 'flex-row flex-wrap' : 'flex-col'
            return (
              <div key={`st-${idx}`} className={`my-3 flex ${dirClass} ${gapClass}`}>
                {p.title ? (
                  <div className="w-full text-[13px] font-semibold text-[var(--ink-primary)]">{String(p.title)}</div>
                ) : null}
                {node.children && (
                  <DilNodeList
                    nodes={node.children}
                    state={state}
                    computed={computed}
                    isDark={isDark}
                    isStreaming={isStreaming}
                    oriQuestion={oriQuestion}
                    imageSearchEnabled={imageSearchEnabled}
                    onSetState={onSetState}
                  />
                )}
              </div>
            )
          }
          case 'Grid': {
            const cols = Number(p.columns) || 2
            const gapClass = p.gap === 'sm' ? 'gap-2' : p.gap === 'lg' ? 'gap-4' : 'gap-3'
            const colClass =
              cols >= 4
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                : cols === 3
                  ? 'grid-cols-1 md:grid-cols-3'
                  : cols === 1
                    ? 'grid-cols-1'
                    : 'grid-cols-1 md:grid-cols-2'
            return (
              <div key={`gr-${idx}`} className="my-3">
                {p.title ? (
                  <div className="mb-2 text-[13px] font-semibold text-[var(--ink-primary)]">{String(p.title)}</div>
                ) : null}
                <div className={`grid items-stretch ${colClass} ${gapClass}`}>
                  {node.children && (
                    <DilNodeList
                      nodes={node.children}
                      state={state}
                      computed={computed}
                      isDark={isDark}
                      isStreaming={isStreaming}
                      oriQuestion={oriQuestion}
                      imageSearchEnabled={imageSearchEnabled}
                      onSetState={onSetState}
                    />
                  )}
                </div>
              </div>
            )
          }
          default:
            return null
        }
      })}
    </>
  )
}

export const RenderedCompiledDoc = React.memo<{
  compiled: CompiledDocument
  degraded?: boolean
  state: Record<string, unknown>
  computed: Record<string, unknown>
  isDark?: boolean
  isStreaming?: boolean
  oriQuestion?: string
  imageSearchEnabled?: boolean
  onSetState: (key: string, value: unknown) => void
}>(({
  compiled,
  degraded,
  state,
  computed,
  isDark = false,
  isStreaming = false,
  oriQuestion,
  imageSearchEnabled = true,
  onSetState
}) => {
  if (degraded) {
    return <MarkdownBlock text={compiled.fallbackMarkdown} />
  }
  return (
    <DilNodeList
      nodes={compiled.nodes}
      state={state}
      computed={computed}
      isDark={isDark}
      isStreaming={isStreaming}
      oriQuestion={oriQuestion}
      imageSearchEnabled={imageSearchEnabled}
      onSetState={onSetState}
    />
  )
})
