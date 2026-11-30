import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
let last = Date.now()
let interval: ReturnType<typeof setInterval> | undefined

function tick() {
  last = Date.now()
  for (const listener of listeners) listener()
}
function visibility() {
  if (interval !== undefined) clearInterval(interval)
  interval = undefined
  if (!document.hidden && listeners.size) {
    tick()
    interval = setInterval(tick, 1000)
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    document.addEventListener('visibilitychange', visibility)
    visibility()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    document.removeEventListener('visibilitychange', visibility)
    visibility()
  }
}
const none = () => () => undefined
const current = () => last
export function useWidgetClock(now?: number) {
  const clock = useSyncExternalStore(now === undefined ? subscribe : none, current, current)
  return now ?? clock
}
