import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useMode } from '../context/ModeContext'
import { LiveStatusBadge } from './LiveStatusBadge'

const NAV = [
  { to: '/overview', label: 'Overview' },
  { to: '/aquatrace', label: 'AquaTrace' },
  { to: '/methanemap', label: 'MethaneMap' },
  { to: '/mineregen', label: 'MineRegen' },
  { to: '/optimise', label: 'Optimise' },
  { to: '/terrascan', label: 'TerraScan' },
  { to: '/map3d', label: '3D GIS' },
  { to: '/about', label: 'About' },
]

export function TopBar() {
  const { mode, setMode } = useMode()
  const { role, isDemoMode, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 overflow-x-auto">
          <NavLink to="/overview" className="font-bold text-teal-800 text-base shrink-0">
            TerraSentinel
          </NavLink>
          <nav className="flex items-center gap-1 text-sm">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap ${
                    isActive ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <LiveStatusBadge />
          <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-100" role="group" aria-label="User mode">
          <button
            type="button"
            aria-pressed={mode === 'public'}
            onClick={() => setMode('public')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
              mode === 'public' ? 'bg-teal-700 text-white' : 'text-slate-700'
            }`}
          >
            Public
          </button>
          <button
            type="button"
            aria-pressed={mode === 'technical'}
            onClick={() => setMode('technical')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
              mode === 'technical' ? 'bg-teal-700 text-white' : 'text-slate-700'
            }`}
          >
            Technical
          </button>
          </div>
          <span className="hidden md:inline-block text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 capitalize">
            {role}{isDemoMode ? ' (demo)' : ''}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  )
}
