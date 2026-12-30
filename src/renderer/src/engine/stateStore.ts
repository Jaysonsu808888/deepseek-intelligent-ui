import { useCallback, useEffect, useRef, useState } from 'react'
import { sandboxClient } from './sandboxClient'

/**
 * Pure merge helper exported for unit tests:
 * preserves user-modified keys (`dirtyKeys`) when streaming updates emit fresh default state.
 */
export function mergeStreamingState(
  prevState: Record<string, unknown>,
  incomingDefaults: Record<string, unknown>,
  dirtyKeys: ReadonlySet<string>
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...prevState }
  for (const [key, value] of Object.entries(incomingDefaults)) {
    if (dirtyKeys.has(key)) {
      // Never snap back user-dragged controls during streaming updates
      continue
    }
    if (!(key in next) || next[key] !== value) {
      next[key] = value
    }
  }
  return next
}

export interface MessageInteractiveState {
  state: Record<string, unknown>
  computed: Record<string, unknown>
  sandboxError: string | null
  setValue: (key: string, value: unknown) => void
  reset: () => void
  dirtyCount: number
}

export function useMessageInteractiveState(
  initialState: Record<string, unknown>,
  computedCode: string,
  restoredState?: Record<string, unknown>,
  onStateChange?: (state: Record<string, unknown>, computed: Record<string, unknown>) => void
): MessageInteractiveState {
  const dirtyKeysRef = useRef<Set<string>>(new Set(Object.keys(restoredState ?? {})))
  const [state, setState] = useState<Record<string, unknown>>(() => ({
    ...initialState,
    ...(restoredState ?? {})
  }))
  const [computed, setComputed] = useState<Record<string, unknown>>({})
  const [sandboxError, setSandboxError] = useState<string | null>(null)
  const initialRef = useRef<string>('')
  const reqTokenRef = useRef(0)

  // Merge new defaults without overwriting user-touched dirtyKeys
  const serializedInitial = JSON.stringify(initialState)
  useEffect(() => {
    if (serializedInitial === initialRef.current) return
    initialRef.current = serializedInitial
    setState((prev) => mergeStreamingState(prev, initialState, dirtyKeysRef.current))
  }, [serializedInitial, initialState])

  // Recompute derived values inside QuickJS WASM sandbox
  useEffect(() => {
    if (!computedCode.trim()) {
      setComputed({})
      setSandboxError(null)
      onStateChange?.(state, {})
      return
    }
    const token = ++reqTokenRef.current
    sandboxClient
      .evalComputed(computedCode, state)
      .then((res) => {
        if (token !== reqTokenRef.current) return
        setComputed(res)
        setSandboxError(null)
        onStateChange?.(state, res)
      })
      .catch((err) => {
        if (token !== reqTokenRef.current) return
        setSandboxError(err instanceof Error ? err.message : '沙箱计算失败')
      })
  }, [computedCode, state])

  const setValue = useCallback((key: string, value: unknown) => {
    dirtyKeysRef.current.add(key)
    setState((prev) => {
      if (Object.is(prev[key], value)) return prev
      return { ...prev, [key]: value }
    })
  }, [])

  const reset = useCallback(() => {
    dirtyKeysRef.current.clear()
    setState({ ...initialState })
  }, [initialState])

  return {
    state,
    computed,
    sandboxError,
    setValue,
    reset,
    dirtyCount: dirtyKeysRef.current.size
  }
}
