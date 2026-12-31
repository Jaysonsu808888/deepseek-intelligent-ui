import React from 'react'
import { InlineMathText } from './RichBlocks'

export interface TimelineItem {
  step?: string
  title: string
  description: string
  tag?: string
}

export const Timeline: React.FC<{
  title?: string
  items: TimelineItem[]
}> = ({ title, items }) => (
  <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
    {title && (
      <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[13px] font-semibold text-[var(--ink-primary)]">
        {title}
      </div>
    )}
    <div className="px-5 py-4">
      <ol className="relative space-y-5 border-l border-[var(--border-strong)] pl-6">
        {items.map((item, idx) => (
          <li key={`${item.title}-${idx}`} className="relative">
            <span className="absolute -left-[34px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--ink-primary)] bg-[var(--bg-main)] text-[10.5px] font-semibold text-[var(--ink-primary)] tabular-nums">
              {item.step ?? idx + 1}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                <InlineMathText text={item.title} />
              </h4>
              {item.tag && (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]">
                  {item.tag}
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
              <InlineMathText text={item.description} />
            </p>
          </li>
        ))}
      </ol>
    </div>
  </div>
)
