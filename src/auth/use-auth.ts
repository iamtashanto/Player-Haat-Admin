import { createContext, useContext } from 'react'
import type { Permission } from '@/lib/permissions'
import type { AdminUser } from './auth-api'

export type Status = 'loading' | 'anonymous' | 'authenticated' | 'unreachable'

export interface AuthState {
  status: Status
  user: AdminUser | null
  retryRestore: () => void
  /** Called once the API has issued an access token (after password + TOTP). */
  completeSignIn: (accessToken: string) => Promise<void>
  signOut: (reason?: 'idle' | 'manual') => Promise<void>
  can: (permission: Permission) => boolean
  signedOutReason: 'idle' | null
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>')
  return v
}
