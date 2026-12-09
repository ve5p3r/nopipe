import { useEffect, useState } from 'react'

export const API = 'https://api.nopipe.io'
export const BASE_CHAIN_ID = 8453
export type Availability = 'checking' | 'reachable' | 'offline'

export function useOperatorAvailability(): Availability {
  const [availability, setAvailability] = useState<Availability>('checking')

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])

    async function checkAvailability() {
      try {
        const response = await fetch(`${API}/health`, { signal, cache: 'no-store' })
        const health = response.ok ? await response.json() : null
        if (!controller.signal.aborted) {
          setAvailability(health?.status === 'ok' && health.chain_id === BASE_CHAIN_ID ? 'reachable' : 'offline')
        }
      } catch {
        if (!controller.signal.aborted) setAvailability('offline')
      }
    }

    void checkAvailability()
    return () => controller.abort()
  }, [])

  return availability
}
