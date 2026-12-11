import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { apiFetch } from '../api/client'
import { SiteInfo } from '../types'

interface RegionContextValue {
  sites: SiteInfo[]
  selectedSiteId: string
  setSelectedSiteId: (id: string) => void
}

const RegionContext = createContext<RegionContextValue | null>(null)

export function RegionProvider({ children }: { children: ReactNode }) {
  const [sites, setSites] = useState<SiteInfo[]>([])
  const [selectedSiteId, setSelectedSiteIdState] = useState<string>(
    sessionStorage.getItem('ts_site') || 'mine-1'
  )

  useEffect(() => {
    apiFetch<SiteInfo[]>('/api/sites')
      .then(setSites)
      .catch(() => setSites([]))
  }, [])

  const setSelectedSiteId = (id: string) => {
    sessionStorage.setItem('ts_site', id)
    setSelectedSiteIdState(id)
  }

  return (
    <RegionContext.Provider value={{ sites, selectedSiteId, setSelectedSiteId }}>
      {children}
    </RegionContext.Provider>
  )
}

export function useRegion() {
  const ctx = useContext(RegionContext)
  if (!ctx) throw new Error('useRegion must be used inside RegionProvider')
  return ctx
}
