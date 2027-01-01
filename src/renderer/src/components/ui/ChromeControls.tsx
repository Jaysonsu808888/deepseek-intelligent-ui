import React from 'react'
import { motion } from 'motion/react'
import { Tooltip } from 'radix-ui'
import { MessageSquarePlus, Search } from 'lucide-react'

const SPRING_PILL = { type: 'spring' as const, stiffness: 520, damping: 36 }

export interface AppTooltipProps {
  content: React.ReactNode
  shortcut?: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  sideOffset?: number
  children: React.ReactElement
}

export const AppTooltip: React.FC<AppTooltipProps> = ({
  content,
  shortcut,
  side = 'bottom',
  sideOffset = 6,
  children
}) => (
  <Tooltip.Root>
    <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content
        side={side}
        sideOffset={sideOffset}
        className="z-[80] inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--ink-primary)] shadow-md select-none"
      >
        <span>{content}</span>
        {shortcut && (
          <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] leading-none text-[var(--ink-secondary)]">
            {shortcut}
          </kbd>
        )}
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
)

export interface ChromeIconButtonProps {
  label: string
  shortcut?: string
  tooltipSide?: 'top' | 'right' | 'bottom' | 'left'
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
  disabled?: boolean
  danger?: boolean
  className?: string
  children: React.ReactNode
}

export const ChromeIconButton: React.FC<ChromeIconButtonProps> = ({
  label,
  shortcut,
  tooltipSide = 'bottom',
  onClick,
  disabled,
  danger,
  className = '',
  children
}) => (
  <AppTooltip content={label} shortcut={shortcut} side={tooltipSide}>
    <motion.button
      type="button"
      whileHover={disabled ? undefined : { y: -0.5 }}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      transition={{ duration: 0.12 }}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-lg p-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] disabled:opacity-45 ${
        danger
          ? 'text-[var(--ink-secondary)] hover:bg-[var(--bg-main)] hover:text-red-500'
          : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
      } ${className}`}
    >
      {children}
    </motion.button>
  </AppTooltip>
)

export const ShimmerNewChatButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <motion.button
    type="button"
    onClick={onClick}
    whileHover={{ y: -0.5 }}
    whileTap={{ scale: 0.985 }}
    transition={{ duration: 0.14 }}
    className="group relative flex w-full items-center justify-between overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3 py-2 text-[13px] font-medium text-[var(--ink-primary)] shadow-2xs transition-colors outline-none hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/60 focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
  >
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[var(--ink-primary)]/[0.06] to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
    />
    <span className="relative z-10 inline-flex items-center gap-2">
      <MessageSquarePlus className="h-4 w-4" />
      <span>新建对话</span>
    </span>
    <kbd className="relative z-10 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[var(--ink-secondary)]">
      Ctrl+N
    </kbd>
  </motion.button>
)

export interface SegmentedOptionItem<T extends string> {
  id: T
  label: string
  badge?: string
  description?: string
}

export interface SpringSegmentedControlProps<T extends string> {
  layoutId: string
  value: T
  options: ReadonlyArray<SegmentedOptionItem<T>>
  onChange: (next: T) => void
  tone?: 'surface' | 'accent'
  size?: 'sm' | 'md'
}

export function SpringSegmentedControl<T extends string>({
  layoutId,
  value,
  options,
  onChange,
  tone = 'accent',
  size = 'md'
}: SpringSegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center rounded-xl border border-[var(--border-hairline)]/70 bg-[var(--bg-subtle)] p-0.5 ${
        size === 'sm' ? 'text-[11.5px]' : 'text-[12px]'
      }`}
    >
      {options.map((opt) => {
        const active = value === opt.id
        const btn = (
          <motion.button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            whileTap={{ scale: 0.96 }}
            onClick={() => onChange(opt.id)}
            className={`relative inline-flex items-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
              size === 'sm' ? 'px-2.5 py-1' : 'px-2.5 py-1'
            } ${
              active
                ? tone === 'accent'
                  ? 'text-[var(--accent-fg)]'
                  : 'text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_PILL}
                className={`absolute inset-0 rounded-lg ${
                  tone === 'accent'
                    ? 'bg-[var(--accent-bg)] shadow-2xs'
                    : 'bg-[var(--bg-main)] border border-[var(--border-hairline)]/70 shadow-2xs'
                }`}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {opt.badge && (
              <span
                className={`relative z-10 rounded px-1 text-[10px] leading-[1.35] ${
                  active
                    ? tone === 'accent'
                      ? 'bg-[var(--accent-fg)]/18 text-[var(--accent-fg)]'
                      : 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-hover)] text-[var(--ink-secondary)]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </motion.button>
        )
        return opt.description ? (
          <AppTooltip key={opt.id} content={opt.description} side="bottom">
            {btn}
          </AppTooltip>
        ) : (
          btn
        )
      })}
    </div>
  )
}

export const CommandTriggerButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <AppTooltip content="打开全局命令面板" shortcut="Ctrl+K" side="bottom">
    <motion.button
      type="button"
      whileHover={{ y: -0.5 }}
      whileTap={{ scale: 0.96 }}
      transition={{ duration: 0.12 }}
      onClick={onClick}
      aria-label="打开命令面板"
      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ink-secondary)] transition-colors outline-none hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
    >
      <Search className="h-3.5 w-3.5" />
      <span className="hidden md:inline">命令</span>
      <kbd className="hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1 py-0.5 font-mono text-[10px] leading-none text-[var(--ink-secondary)] sm:inline">
        Ctrl K
      </kbd>
    </motion.button>
  </AppTooltip>
)
