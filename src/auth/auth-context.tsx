import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ApiError, refreshAccessToken, setUnauthorizedHandler, tokenStore } from '@/lib/api'
import { can } from '@/lib/permissions'
import { fetchMe, serverLogout, type AdminUser } from './auth-api'
import { AuthContext, type AuthState, type Status } from './use-auth'

/** Auto sign-out after this long without any interaction. */
const IDLE_TIMEOUT_MS = 15 * 60 * 1000
const ACTIVITY_EVENTS = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<AdminUser | null>(null)
  const [signedOutReason, setReason] = useState<'idle' | null>(null)
  const [restoreAttempt, setRestoreAttempt] = useState(0)
  const retryRestore = useCallback(() => {
    setStatus('loading')
    setRestoreAttempt((attempt) => attempt + 1)
  }, [])
  const qc = useQueryClient()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const clear = useCallback(() => {
    tokenStore.set(null)
    setUser(null)
    setStatus('anonymous')
    qc.clear()
  }, [qc])

  const signOut = useCallback(
    async (reason: 'idle' | 'manual' = 'manual') => {
      await serverLogout()
      setReason(reason === 'idle' ? 'idle' : null)
      clear()
    },
    [clear],
  )

  const completeSignIn = useCallback(async (accessToken: string) => {
    tokenStore.set(accessToken)
    try {
      setUser(await fetchMe())
      setReason(null)
      setStatus('authenticated')
    } catch (e) {
      tokenStore.set(null)
      await serverLogout()
      throw e
    }
  }, [])

  // Restore the session after a reload: the refresh cookie → new in-memory access token.
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const token = tokenStore.get() ?? await refreshAccessToken()
        if (!alive) return
        if (!token) return setStatus('anonymous')
        const me = await fetchMe()
        if (alive) {
          setUser(me)
          setStatus('authenticated')
        }
      } catch (error) {
        if (!alive) return
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) clear()
        else setStatus('unreachable')
      }
    })()
    return () => {
      alive = false
    }
  }, [clear, restoreAttempt])

  // A 401 that refresh could not fix means the session is gone.
  useEffect(() => {
    setUnauthorizedHandler(clear)
    return () => setUnauthorizedHandler(null)
  }, [clear])

  // Idle timeout.
  useEffect(() => {
    if (status !== 'authenticated') return
    const reset = () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void signOut('idle'), IDLE_TIMEOUT_MS)
    }
    reset()
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    return () => {
      clearTimeout(timer.current)
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [status, signOut])

  const value = useMemo<AuthState>(
    () => ({ status, user, retryRestore, completeSignIn, signOut, signedOutReason, can: (p) => user?.staffRole ? user.staffPermissions?.includes(p) === true : can(user?.role, p) }),
    [status, user, retryRestore, completeSignIn, signOut, signedOutReason],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
