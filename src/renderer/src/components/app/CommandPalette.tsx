import React, { useEffect } from 'react'
import { Command } from 'cmdk'
import { Dialog } from 'radix-ui'
import {
  Bell,
  Cpu,
  LayoutGrid,
  MessageSquare,
  MessageSquarePlus,
  Monitor,
  Moon,
  PanelLeft,
  RefreshCw,
  RotateCcw,
  Settings,
  Sun,
  Zap,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import type { Conversation, ModelId, ReasoningEffortUI, ThemeMode } from '@shared/types'

export interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  conversations: Conversation[]
  currentModel: ModelId
  currentEffort: ReasoningEffortUI
  currentTheme: ThemeMode
  pageZoom: number
  onNewChat: () => void
  onToggleSidebar: () => void
  onOpenSymbolLib: () => void
  onOpenSettings: () => void
  onOpenFeedback: () => void
  onCheckUpdates: () => void
  onRefreshBalance: () => void
  onSelectModel: (model: ModelId) => void
  onSelectEffort: (effort: ReasoningEffortUI) => void
  onSelectTheme: (theme: ThemeMode) => void
  onZoomChange: (zoom: number) => void
  onSelectConversation: (convId: string) => void
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onOpenChange,
  conversations,
  currentModel,
  currentEffort,
  currentTheme,
  pageZoom,
  onNewChat,
  onToggleSidebar,
  onOpenSymbolLib,
  onOpenSettings,
  onOpenFeedback,
  onCheckUpdates,
  onRefreshBalance,
  onSelectModel,
  onSelectEffort,
  onSelectTheme,
  onZoomChange,
  onSelectConversation
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey) && !e.altKey) {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  const run = (fn: () => void) => {
    onOpenChange(false)
    fn()
  }

  const itemClass =
    'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-[var(--ink-primary)] transition-colors outline-none data-[selected=true]:bg-[var(--bg-hover)]'

  const groupClass =
    '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-[var(--ink-secondary)]'

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="全局命令面板"
      overlayClassName="fixed inset-0 z-[70] bg-black/45 backdrop-blur-[1.5px]"
      contentClassName="fixed left-1/2 top-[15%] z-[71] w-[calc(100%-2rem)] max-w-[540px] -translate-x-1/2 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xl outline-none"
    >
      <Dialog.Title className="sr-only">全局命令面板</Dialog.Title>
      <Dialog.Description className="sr-only">
        快速搜索并执行新建对话、切换模型与思考强度、调整主题缩放或跳转历史会话
      </Dialog.Description>

      <div className="border-b border-[var(--border-hairline)] px-4 py-3">
        <Command.Input
          autoFocus
          placeholder="搜索命令、模型、设置或历史对话..."
          className="w-full bg-transparent text-[13.5px] text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none"
        />
      </div>

      <Command.List className="max-h-[380px] overflow-y-auto p-2">
        <Command.Empty className="py-8 text-center text-[12.5px] text-[var(--ink-secondary)]">
          未找到匹配项，试试输入「深色」「极速」「缩放」或对话标题
        </Command.Empty>

        <Command.Group heading="常用操作" className={groupClass}>
          <Command.Item
            value="new-chat 新建对话"
            keywords={['new', 'chat', 'xinjian', 'duihua', '新对话']}
            onSelect={() => run(onNewChat)}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              新建对话
            </span>
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
              Ctrl+N
            </kbd>
          </Command.Item>

          <Command.Item
            value="toggle-sidebar 切换侧边栏"
            keywords={['sidebar', 'cebianlan', '展开', '收起']}
            onSelect={() => run(onToggleSidebar)}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <PanelLeft className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              展开 / 收起侧边栏
            </span>
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
              Ctrl+B
            </kbd>
          </Command.Item>

          <Command.Item
            value="symbol-library 内置图元库"
            keywords={['symbol', 'circuit', 'tuyuan', '电路库', '符号']}
            onSelect={() => run(onOpenSymbolLib)}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <LayoutGrid className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              打开内置图元库（44 类电路符号）
            </span>
          </Command.Item>

          <Command.Item
            value="open-settings 打开设置"
            keywords={['settings', 'shezhi', 'api key', '配置']}
            onSelect={() => run(onOpenSettings)}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <Settings className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              打开设置
            </span>
          </Command.Item>

          <Command.Item
            value="refresh-balance 刷新余额"
            keywords={['balance', 'yue', '钱', '余额']}
            onSelect={() => run(onRefreshBalance)}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              刷新 DeepSeek 账户余额
            </span>
          </Command.Item>

          <Command.Item
            value="feedback 意见反馈"
            keywords={['feedback', 'fankui', 'bug', '反馈']}
            onSelect={() => run(onOpenFeedback)}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              提交意见反馈
            </span>
          </Command.Item>

          <Command.Item
            value="check-updates 检查更新"
            keywords={['update', 'gengxin', 'version', '版本']}
            onSelect={() => run(onCheckUpdates)}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              检查软件更新
            </span>
          </Command.Item>
        </Command.Group>

        <Command.Separator className="my-1.5 h-px bg-[var(--border-hairline)]" />

        <Command.Group heading="模型与思考强度" className={groupClass}>
          <Command.Item
            value="model-flash 切换 deepseek-flash"
            keywords={['flash', '快', '模型']}
            onSelect={() => run(() => onSelectModel('deepseek-flash'))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <Cpu className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              模型：deepseek-flash（快）
            </span>
            {currentModel === 'deepseek-flash' && (
              <span className="text-[11px] font-medium text-[var(--accent-blue)]">当前</span>
            )}
          </Command.Item>

          <Command.Item
            value="model-pro 切换 deepseek-v4-pro"
            keywords={['pro', 'v4', '强', '模型']}
            onSelect={() => run(() => onSelectModel('deepseek-v4-pro'))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <Cpu className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              模型：deepseek-v4-pro（强）
            </span>
            {currentModel === 'deepseek-v4-pro' && (
              <span className="text-[11px] font-medium text-[var(--accent-blue)]">当前</span>
            )}
          </Command.Item>

          {(
            [
              ['off', '思考强度：极速（关闭思考 · 首字秒出）', ['fast', 'off', 'jisu', '极速', '关闭思考']],
              ['low', '思考强度：Low（简洁快速）', ['low', '低', '快']],
              ['medium', '思考强度：Medium（均衡推理）', ['medium', '中']],
              ['high', '思考强度：High（推荐 · 结构更稳）', ['high', '高', '推荐']],
              ['extra', '思考强度：Extra（最大思考深度）', ['extra', 'max', '最高']]
            ] as const
          ).map(([id, label, kws]) => (
            <Command.Item
              key={id}
              value={`effort-${id} ${label}`}
              keywords={[...kws]}
              onSelect={() => run(() => onSelectEffort(id))}
              className={itemClass}
            >
              <span className="inline-flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                {label}
              </span>
              {currentEffort === id && (
                <span className="text-[11px] font-medium text-[var(--accent-blue)]">当前</span>
              )}
            </Command.Item>
          ))}
        </Command.Group>

        <Command.Separator className="my-1.5 h-px bg-[var(--border-hairline)]" />

        <Command.Group heading="外观与缩放" className={groupClass}>
          <Command.Item
            value="theme-light 浅色主题"
            keywords={['light', 'qianse', '主题', '白色']}
            onSelect={() => run(() => onSelectTheme('light'))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <Sun className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              切换为浅色主题
            </span>
            {currentTheme === 'light' && (
              <span className="text-[11px] font-medium text-[var(--accent-blue)]">当前</span>
            )}
          </Command.Item>
          <Command.Item
            value="theme-dark 深色主题"
            keywords={['dark', 'shense', '黑色', '暗黑', '主题']}
            onSelect={() => run(() => onSelectTheme('dark'))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <Moon className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              切换为深色主题
            </span>
            {currentTheme === 'dark' && (
              <span className="text-[11px] font-medium text-[var(--accent-blue)]">当前</span>
            )}
          </Command.Item>
          <Command.Item
            value="theme-system 跟随系统主题"
            keywords={['system', 'auto', 'xitong', '跟随']}
            onSelect={() => run(() => onSelectTheme('system'))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <Monitor className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              主题跟随系统
            </span>
            {currentTheme === 'system' && (
              <span className="text-[11px] font-medium text-[var(--accent-blue)]">当前</span>
            )}
          </Command.Item>
          <Command.Item
            value="zoom-in 放大页面"
            keywords={['zoom', 'fangda', '缩放', '放大']}
            onSelect={() => run(() => onZoomChange(Math.min(150, pageZoom + 5)))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <ZoomIn className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              放大页面（+5%）
            </span>
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
              Ctrl++
            </kbd>
          </Command.Item>
          <Command.Item
            value="zoom-out 缩小页面"
            keywords={['zoom', 'suoxiao', '缩放', '缩小']}
            onSelect={() => run(() => onZoomChange(Math.max(75, pageZoom - 5)))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <ZoomOut className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              缩小页面（-5%）
            </span>
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
              Ctrl+-
            </kbd>
          </Command.Item>
          <Command.Item
            value="zoom-reset 重置缩放"
            keywords={['zoom', 'reset', 'chongzhi', '100%', '缩放']}
            onSelect={() => run(() => onZoomChange(100))}
            className={itemClass}
          >
            <span className="inline-flex items-center gap-2">
              <RotateCcw className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              重置页面缩放（当前 {pageZoom}%）
            </span>
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
              Ctrl+0
            </kbd>
          </Command.Item>
        </Command.Group>

        {conversations.length > 0 && (
          <>
            <Command.Separator className="my-1.5 h-px bg-[var(--border-hairline)]" />
            <Command.Group heading="历史对话" className={groupClass}>
              {conversations.slice(0, 12).map((conv) => (
                <Command.Item
                  key={conv.id}
                  value={`conv-${conv.id} ${conv.title}`}
                  keywords={[conv.title, '历史', '对话']}
                  onSelect={() => run(() => onSelectConversation(conv.id))}
                  className={itemClass}
                >
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
                    <span className="truncate">{conv.title}</span>
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          </>
        )}
      </Command.List>
    </Command.Dialog>
  )
}
