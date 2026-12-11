import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { apiFetch } from '../api/client'
import { SiteInfo } from '../types'

type ModuleKey = SiteInfo['module']

// Used before /api/sites has loaded, or if it fails
const DEFAULT_SITE: Record<ModuleKey, string> = {
  aquatrace: 'aqua-1',
  methanemap: 'methane-1',
  mineregen: 'mine-1',
}

interface RegionContextValue {
  sites: SiteInfo[]
  /** The site that was picked last, in any module (the 3D map flies to it). */
  selectedSiteId: string
  /** Pick a site. This also becomes the selected site for that site's module. */
  setSelectedSiteId: (id: string) => void
  /** The selected site for one module. Each module remembers its own choice. */
  siteFor: (module: ModuleKey) => string
  /** All sites that belong to one module. */
  sitesFor: (module: ModuleKey) => SiteInfo[]
}

const RegionContext = createContext<RegionContextValue | null>(null)

function readStoredChoices(): Partial<Record<ModuleKey, string>> {
  try {
    return JSON.parse(sessionStorage.getItem('ts_sites_by_module') || '{}')
  } catch {
    return {}
  }
}

export function RegionProvider({ children }: { children: ReactNode }) {
  const [sites, setSites] = useState<SiteInfo[]>([])
  const [choices, setChoices] = useState<Partial<Record<ModuleKey, string>>>(readStoredChoices)
  const [selectedSiteId, setSelectedSiteIdState] = useState<string>(
    sessionStorage.getItem('ts_site') || 'mine-1'
  )

  useEffect(() => {
    apiFetch<SiteInfo[]>('/api/sites')
      .then(setSites)
      .catch(() => setSites([]))
  }, [])

  const sitesFor = (module: ModuleKey) => sites.filter((s) => s.module === module)

  const siteFor = (module: ModuleKey) => {
    const chosen = choices[module]
    const options = sitesFor(module)
    // Until the site list arrives, trust the saved choice (or the default)
    if (options.length === 0) return chosen || DEFAULT_SITE[module]
    // If the saved choice no longer exists, use the module's first site
    return options.some((s) => s.id === chosen) ? (chosen as string) : options[0].id
  }

  const setSelectedSiteId = (id: string) => {
    sessionStorage.setItem('ts_site', id)
    setSelectedSiteIdState(id)
    const site = sites.find((s) => s.id === id)
    if (site) {
      const next = { ...choices, [site.module]: id }
      sessionStorage.setItem('ts_sites_by_module', JSON.stringify(next))
      setChoices(next)
    }
  }

  return (
    <RegionContext.Provider value={{ sites, selectedSiteId, setSelectedSiteId, siteFor, sitesFor }}>
      {children}
    </RegionContext.Provider>
  )
}

export function useRegion() {
  const ctx = useContext(RegionContext)
  if (!ctx) throw new Error('useRegion must be used inside RegionProvider')
  return ctx
}
