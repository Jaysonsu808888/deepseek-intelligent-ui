import type { ModelId, ReasoningEffortUI } from './types'

const env =
  typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
    : typeof process !== 'undefined'
      ? process.env
      : {}

export const APP_CONFIG = {
  appName: 'Deepseek Intelligent UI',
  version: '1.9.0',
  displayVersion: 'V1.9',
  githubOwner: env.VITE_GH_OWNER || 'Jaysonsu808888',
  githubRepo: env.VITE_GH_REPO || 'deepseek-intelligent-ui',
  defaultBaseUrl: 'https://api.deepseek.com',
  updateFeedUrl: env.VITE_UPDATE_FEED_URL || '',
  feedbackRelayUrl: env.VITE_FEEDBACK_RELAY_URL || '',
  feedbackAppSecret: env.VITE_FEEDBACK_APP_SECRET || '',
  sentryDsn: env.VITE_SENTRY_DSN || ''
} as const

export function getGitHubRepoUrl(): string {
  return `https://github.com/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}`
}

export function getGitHubReleasesUrl(): string {
  return `${getGitHubRepoUrl()}/releases`
}

export function getGitHubNewIssueUrl(title: string, body: string): string {
  const params = new URLSearchParams({
    title,
    body,
    labels: 'user-feedback'
  })
  return `${getGitHubRepoUrl()}/issues/new?${params.toString()}`
}

export const MODEL_OPTIONS: Array<{
  id: ModelId
  label: string
  badge: string
  description: string
}> = [
  {
    id: 'deepseek-flash',
    label: 'deepseek-flash',
    badge: '快',
    description: '日常交互与快速出图'
  },
  {
    id: 'deepseek-v4-pro',
    label: 'deepseek-v4-pro',
    badge: '强',
    description: '复杂电路推导与深度分析'
  }
]

export const REASONING_EFFORT_OPTIONS: Array<{
  id: ReasoningEffortUI
  label: string
  apiValue: 'low' | 'medium' | 'high' | 'max' | null
  description: string
}> = [
  { id: 'off', label: '极速', apiValue: null, description: '关闭思考 · 首字秒出' },
  { id: 'low', label: 'Low', apiValue: 'low', description: '简洁快速' },
  { id: 'medium', label: 'Medium', apiValue: 'medium', description: '均衡推理' },
  { id: 'high', label: 'High', apiValue: 'high', description: '推荐 · 结构更稳' },
  { id: 'extra', label: 'Extra', apiValue: 'max', description: '最大思考深度' }
]

export function mapReasoningEffortToApi(
  effort: ReasoningEffortUI
): 'low' | 'medium' | 'high' | 'max' | null {
  switch (effort) {
    case 'off':
      return null
    case 'low':
      return 'low'
    case 'medium':
      return 'medium'
    case 'high':
      return 'high'
    case 'extra':
      return 'max'
  }
}

export const STARTER_PROMPTS = [
  {
    id: 'flowchart',
    category: '流程图',
    title: '负反馈放大电路的设计流程',
    prompt: '请说明负反馈放大电路的设计流程',
    hint: '带判断分支的自动布局流程图'
  },
  {
    id: 'compare-circuit',
    category: '双电路对比',
    title: '电压并联 vs 电流并联负反馈',
    prompt: '电压并联负反馈和电流并联负反馈区别',
    hint: '双电路图 + 滑杆 + 读数 + 对比表'
  },
  {
    id: 'waveform',
    category: '波形与滑杆',
    title: 'RC 低通滤波为什么衰减高频',
    prompt: 'RC 低通滤波为什么衰减高频',
    hint: '实时频响曲线 + 参数滑杆联动'
  },
  {
    id: 'concept',
    category: '纯文字公式',
    title: '深度负反馈条件的物理意义',
    prompt: '什么是深度负反馈条件？它在电路分析中有什么物理意义？',
    hint: '精简推导 + 独立公式块，不凑滑杆'
  }
] as const
