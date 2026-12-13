import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { backend } from '@/lib/backend'
import type { Profile } from '@/lib/types'

interface Auth {
  loading: boolean
  profile: Profile | null
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
}

const AuthContext = createContext<Auth | null>(null)
export const useAuth = () => useContext(AuthContext)!

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ loading: boolean; profile: Profile | null }>({ loading: true, profile: null })
  const queryClient = useQueryClient()

  const refresh = useCallback(async () => {
    try {
      const session = await backend.getSession()
      const profile = session ? (await backend.list<Profile>('profiles', { eq: { id: session.userId } }))[0] : null
      setState({ loading: false, profile: profile?.active ? profile : null })
    } catch (error) {
      console.error(error)
      setState({ loading: false, profile: null })
    }
  }, [])

  useEffect(() => {
    void refresh()
    return backend.onAuthChange(() => void refresh())
  }, [refresh])

  const value: Auth = {
    ...state,
    async signIn(email, password) {
      await backend.signIn(email, password)
      const session = await backend.getSession()
      const profile = session ? (await backend.list<Profile>('profiles', { eq: { id: session.userId } }))[0] : null
      if (!profile?.active) {
        await backend.signOut()
        throw new Error('This account is not active. Ask your administrator.')
      }
      setState({ loading: false, profile })
    },
    async signOut() {
      await backend.signOut()
      queryClient.clear()
      setState({ loading: false, profile: null })
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
