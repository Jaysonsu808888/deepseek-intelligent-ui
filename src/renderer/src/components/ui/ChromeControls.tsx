import React from 'react'
import { motion } from 'motion/react'
import { Tooltip } from 'radix-ui'
import { MessageSquarePlus, Search } from 'lucide-react'

const SPRING_PILL = { type: 'spring' as const, stiffness: 460, damping: 32, mass: 0.85 }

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
        className="ios-glass-surface z-[80] inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium text-[var(--ink-primary)] select-none"
      >
        <span>{content}</span>
        {shortcut && (
          <kbd className="rounded-full border border-[var(--border-hairline)]/80 bg-[var(--bg-subtle)]/80 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[var(--ink-secondary)]">
            {shortcut}
          </kbd>
        )}
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
)

export interface LiquidGlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'subtle' | 'danger'
  size?: 'sm' | 'md'
}

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  variant = 'default',
  size = 'md',
  className = '',
  disabled,
  children,
  ...rest
}) => {
  const variantClass =
    variant === 'primary'
      ? 'ios-glass-btn-primary disabled:opacity-45'
      : variant === 'danger'
        ? 'ios-glass-btn text-[#DC2626] hover:text-[#B91C1C] dark:text-[#FCA5A5] dark:hover:text-[#FECACA] disabled:opacity-45'
        : variant === 'subtle'
          ? 'rounded-full bg-transparent text-[var(--ink-secondary)] transition-colors hover:bg-[var(--glass-track-bg)] hover:text-[var(--ink-primary)] disabled:opacity-45'
          : 'ios-glass-btn disabled:opacity-45'

  const sizeClass =
    size === 'sm'
      ? 'px-3 py-1 text-[11.5px] gap-1.5'
      : 'px-4 py-1.5 text-[12.5px] gap-1.5'

  return (
    <button
      type={rest.type ?? 'button'}
      disabled={disabled}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${sizeClass} ${variantClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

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
      whileTap={disabled ? undefined : { scale: 0.92 }}
      transition={SPRING_PILL}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`ios-glass-icon-btn inline-flex items-center justify-center rounded-full p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] disabled:opacity-45 ${
        danger ? 'hover:!text-red-500' : ''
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
    whileTap={{ scale: 0.975 }}
    transition={SPRING_PILL}
    className="ios-glass-btn group flex w-full items-center justify-between rounded-full px-3.5 py-2 text-[13px] font-medium text-[var(--ink-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
  >
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full dark:via-white/15"
    />
    <span className="relative z-10 inline-flex items-center gap-2">
      <MessageSquarePlus className="h-4 w-4" />
      <span>新建对话</span>
    </span>
    <kbd className="relative z-10 rounded-full border border-[var(--border-hairline)]/80 bg-[var(--bg-subtle)]/75 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[var(--ink-secondary)]">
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
      className={`ios-glass-track inline-flex items-center rounded-full p-0.5 ${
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
            whileTap={{ scale: 0.95 }}
            onClick={() => onChange(opt.id)}
            className={`relative inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
              size === 'sm' ? 'px-2.5 py-1' : 'px-3 py-1'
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
                className={`absolute inset-0 rounded-full ${
                  tone === 'accent' ? 'ios-glass-lens-accent' : 'ios-glass-lens'
                }`}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {opt.badge && (
              <span
                className={`relative z-10 rounded-full px-1.5 text-[10px] leading-[1.35] ${
                  active
                    ? tone === 'accent'
                      ? 'bg-[var(--accent-fg)]/18 text-[var(--accent-fg)]'
                      : 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-hover)]/80 text-[var(--ink-secondary)]'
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
      whileTap={{ scale: 0.95 }}
      transition={SPRING_PILL}
      onClick={onClick}
      aria-label="打开命令面板"
      className="ios-glass-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-medium text-[var(--ink-secondary)] outline-none hover:text-[var(--ink-primary)] focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
    >
      <Search className="h-3.5 w-3.5" />
      <span className="hidden md:inline">命令</span>
      <kbd className="hidden rounded-full border border-[var(--border-hairline)]/80 bg-[var(--bg-subtle)]/75 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[var(--ink-secondary)] sm:inline">
        Ctrl K
      </kbd>
    </motion.button>
  </AppTooltip>
)
