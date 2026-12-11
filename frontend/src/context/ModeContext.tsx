import { createContext, useContext, useState, ReactNode } from 'react'

export type UserMode = 'public' | 'technical'

interface ModeContextValue {
  mode: UserMode
  setMode: (m: UserMode) => void
  hasChosen: boolean
  chooseMode: (m: UserMode) => void
}

const ModeContext = createContext<ModeContextValue | null>(null)

export function ModeProvider({ children }: { children: ReactNode }) {
  const saved = sessionStorage.getItem('ts_mode') as UserMode | null
  const [mode, setModeState] = useState<UserMode>(saved || 'public')
  const [hasChosen, setHasChosen] = useState<boolean>(Boolean(saved))

  const setMode = (m: UserMode) => {
    sessionStorage.setItem('ts_mode', m)
    setModeState(m)
  }

  const chooseMode = (m: UserMode) => {
    setMode(m)
    setHasChosen(true)
  }

  return (
    <ModeContext.Provider value={{ mode, setMode, hasChosen, chooseMode }}>
      {children}
    </ModeContext.Provider>
  )
}

export function useMode() {
  const ctx = useContext(ModeContext)
  if (!ctx) throw new Error('useMode must be used inside ModeProvider')
  return ctx
}
