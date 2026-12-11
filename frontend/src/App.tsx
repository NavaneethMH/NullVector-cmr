import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { TopBar } from './components/TopBar'
import { ProtectedRoute } from './components/ProtectedRoute'
import { LoadingState } from './components/States'
import { AuthProvider } from './context/AuthContext'
import { ModeProvider } from './context/ModeContext'
import { RegionProvider } from './context/RegionContext'
import { LiveFeedProvider } from './context/LiveFeedContext'
import { LiveToasts } from './components/LiveToasts'
import { TopoBackground } from './components/motion/TopoBackground'
import { About } from './pages/About'
import { AquaTrace } from './pages/AquaTrace'
import { Login } from './pages/Login'
import { MethaneMap } from './pages/MethaneMap'
import { MineRegen } from './pages/MineRegen'
import { Optimise } from './pages/Optimise'
import { Overview } from './pages/Overview'
import { Register } from './pages/Register'
import { TerraScan } from './pages/TerraScan'
import { Welcome } from './pages/Welcome'

const Map3D = lazy(() => import('./pages/Map3D').then((m) => ({ default: m.Map3D })))

function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  return (
    // `isolate` keeps the contour background above the page colour but behind content
    <div className="relative isolate min-h-screen bg-paper">
      <TopoBackground />
      <TopBar />
      <main key={pathname} className="page-enter">{children}</main>
      <LiveToasts />
    </div>
  )
}

export default function App() {
  return (
      <AuthProvider>
      <RegionProvider>
      <ModeProvider>
      <LiveFeedProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Welcome />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/overview" element={<ProtectedRoute><Layout><Overview /></Layout></ProtectedRoute>} />
            <Route path="/aquatrace" element={<ProtectedRoute><Layout><AquaTrace /></Layout></ProtectedRoute>} />
            <Route path="/methanemap" element={<ProtectedRoute><Layout><MethaneMap /></Layout></ProtectedRoute>} />
            <Route path="/mineregen" element={<ProtectedRoute><Layout><MineRegen /></Layout></ProtectedRoute>} />
            <Route path="/optimise" element={<ProtectedRoute><Layout><Optimise /></Layout></ProtectedRoute>} />
            <Route path="/terrascan" element={<ProtectedRoute><Layout><TerraScan /></Layout></ProtectedRoute>} />
            <Route path="/map3d" element={<ProtectedRoute><Layout><Suspense fallback={<LoadingState />}><Map3D /></Suspense></Layout></ProtectedRoute>} />
            <Route path="/about" element={<Layout><About /></Layout>} />
          <Route
            path="*"
            element={
              <Layout>
                <div className="max-w-lg mx-auto px-4 py-16 space-y-3">
                  <h1 className="text-2xl font-bold">This page does not exist</h1>
                  <p className="text-muted">Check the address, or go back to the overview.</p>
                  <Link to="/overview" className="link">Go to overview</Link>
                </div>
              </Layout>
            }
          />
        </Routes>
      </BrowserRouter>
    </LiveFeedProvider>
    </ModeProvider>
    </RegionProvider>
    </AuthProvider>
  )
}
