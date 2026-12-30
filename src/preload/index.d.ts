import type { DeepSeekUIBridge } from './index'

declare global {
  interface Window {
    deepseekUI: DeepSeekUIBridge
  }
}

export {}
