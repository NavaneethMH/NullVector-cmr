import { useRegion } from '../context/RegionContext'
import { SiteInfo } from '../types'

/**
 * Lets the user switch between sites of one module.
 * Hidden when the module has only one site, since there is nothing to choose.
 */
export function SitePicker({ module }: { module: SiteInfo['module'] }) {
  const { sitesFor, siteFor, setSelectedSiteId } = useRegion()
  const options = sitesFor(module)
  if (options.length < 2) return null

  return (
    <div>
      <label htmlFor={`site-${module}`} className="label">Site</label>
      <select
        id={`site-${module}`}
        value={siteFor(module)}
        onChange={(e) => setSelectedSiteId(e.target.value)}
        className="field"
      >
        {options.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
    </div>
  )
}
