import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getMe, login, type User } from '../api/auth.ts'

export type Session = {
  token: string
  user: User
}

type AuthContextValue = {
  session: Session | null
  isReady: boolean
  signIn: (email: string, password: string) => Promise<Session>
  signOut: () => void
}

const STORAGE_KEY = 'cheatpeeper.token'
const AuthContext = createContext<AuthContextValue | null>(null)

// Holds the signed-in user for the whole app. The token lives in sessionStorage
// so refreshing keeps the user signed in, but closing the tab signs them out.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    const token = sessionStorage.getItem(STORAGE_KEY)

    if (!token) {
      setIsReady(true)
      return
    }

    let active = true

    getMe(token)
      .then((user) => {
        if (active) setSession({ token, user })
      })
      .catch(() => {
        sessionStorage.removeItem(STORAGE_KEY)
      })
      .finally(() => {
        if (active) setIsReady(true)
      })

    return () => {
      active = false
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<Session> => {
    const { access_token } = await login(email, password)
    const user = await getMe(access_token)
    const next = { token: access_token, user }

    sessionStorage.setItem(STORAGE_KEY, access_token)
    setSession(next)
    return next
  }, [])

  const signOut = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY)
    setSession(null)
  }, [])

  const value = useMemo(
    () => ({ session, isReady, signIn, signOut }),
    [session, isReady, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.')
  }

  return context
}
