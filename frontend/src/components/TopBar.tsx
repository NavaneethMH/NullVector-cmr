import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useMode } from '../context/ModeContext'
import { LiveStatusBadge } from './LiveStatusBadge'

// Pages limited to some roles carry the roles that may see them
export const RESEARCH_ROLES = ['researcher', 'agency', 'admin'] as const
const NAV: { to: string; label: string; roles?: readonly string[] }[] = [
  { to: '/explore', label: 'Explore' },
  { to: '/place', label: 'My place' },
  { to: '/overview', label: 'Overview' },
  { to: '/aquatrace', label: 'AquaTrace' },
  { to: '/methanemap', label: 'MethaneMap' },
  { to: '/mineregen', label: 'MineRegen' },
  { to: '/trends', label: 'Trends' },
  { to: '/optimise', label: 'Optimise', roles: RESEARCH_ROLES },
  { to: '/terrascan', label: 'TerraScan' },
  { to: '/about', label: 'About' },
]

function ModeToggle() {
  const { mode, setMode } = useMode()
  const option = (value: 'public' | 'technical', label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => setMode(value)}
      className={`px-2.5 py-1 text-xs font-semibold rounded ${
        mode === value ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  )
  return (
    <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Level of detail">
      {option('public', 'Simple')}
      {option('technical', 'Technical')}
    </div>
  )
}

export function TopBar() {
  const { role, isDemoMode, logout } = useAuth()
  const nav = NAV.filter((item) => !item.roles || item.roles.includes(role))
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  // Active page gets an underline in the accent colour instead of a filled pill
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap border-b-2 py-4 text-sm font-medium ${
      isActive ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'
    }`

  return (
    <header className="sticky top-0 z-[1000] border-b border-line bg-paper">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-6">
          <NavLink to="/explore" className="font-display text-lg font-bold text-ink" style={{ fontStretch: '88%' }}>
            TerraSentinel
          </NavLink>
          <nav className="hidden items-center gap-4 whitespace-nowrap xl:flex" aria-label="Main">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-3 whitespace-nowrap xl:flex">
          <ModeToggle />
          <span className="text-xs text-muted capitalize">
            {role}{isDemoMode ? ' (demo)' : ''}
          </span>
          <button type="button" onClick={handleLogout} className="text-sm font-medium text-muted hover:text-ink">
            Sign out
          </button>
        </div>

        <button
          type="button"
          className="xl:hidden inline-flex items-center gap-1.5 text-sm font-medium"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          Menu
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-line px-4 pb-4 xl:hidden">
          <nav className="grid grid-cols-2 gap-x-4 sm:grid-cols-4" aria-label="Main">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `py-2.5 text-sm font-medium ${isActive ? 'text-accent underline underline-offset-4' : 'text-ink'}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <ModeToggle />
            <LiveStatusBadge />
            <span className="text-xs text-muted capitalize">{role}{isDemoMode ? ' (demo)' : ''}</span>
            <button type="button" onClick={handleLogout} className="ml-auto text-sm font-medium text-muted hover:text-ink">
              Sign out
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
