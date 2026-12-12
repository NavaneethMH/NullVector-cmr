import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { TopBar } from './components/TopBar'
import { ProtectedRoute } from './components/ProtectedRoute'
import { LoadingState } from './components/States'
import { AuthProvider } from './context/AuthContext'
import { ModeProvider } from './context/ModeContext'
import { RegionProvider } from './context/RegionContext'
import { LiveFeedProvider } from './context/LiveFeedContext'
import { LiveToasts } from './components/LiveToasts'
import { About } from './pages/About'
import { AquaTrace } from './pages/AquaTrace'
import { Login } from './pages/Login'
import { MethaneMap } from './pages/MethaneMap'
import { MineRegen } from './pages/MineRegen'
import { Optimise } from './pages/Optimise'
import { Overview } from './pages/Overview'
import { Trends } from './pages/Trends'
import { RESEARCH_ROLES } from './components/TopBar'
import { Labelling } from './pages/Labelling'
import { Place } from './pages/Place'
import { Register } from './pages/Register'
import { TerraScan } from './pages/TerraScan'
import { Welcome } from './pages/Welcome'

const Explore = lazy(() => import('./pages/Explore').then((m) => ({ default: m.Explore })))

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <TopBar />
      <main>{children}</main>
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
            <Route path="/mineregen/labelling" element={<ProtectedRoute><Layout><Labelling /></Layout></ProtectedRoute>} />
            <Route path="/place" element={<ProtectedRoute><Layout><Place /></Layout></ProtectedRoute>} />
            <Route path="/trends" element={<ProtectedRoute><Layout><Trends /></Layout></ProtectedRoute>} />
            <Route path="/optimise" element={<ProtectedRoute allowedRoles={[...RESEARCH_ROLES]}><Layout><Optimise /></Layout></ProtectedRoute>} />
            <Route path="/terrascan" element={<ProtectedRoute><Layout><TerraScan /></Layout></ProtectedRoute>} />
            <Route path="/explore" element={<ProtectedRoute><Layout><Suspense fallback={<LoadingState />}><Explore /></Suspense></Layout></ProtectedRoute>} />
            {/* The old 3D map page became Explore */}
            <Route path="/map3d" element={<Navigate to="/explore" replace />} />
            <Route path="/about" element={<Layout><About /></Layout>} />
          <Route
            path="*"
            element={
              <Layout>
                <div className="max-w-lg mx-auto px-4 py-16 space-y-3">
                  <h1 className="text-2xl font-bold">This page does not exist</h1>
                  <p className="text-muted">Check the address, or start again from Explore.</p>
                  <Link to="/explore" className="link">Go to Explore</Link>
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
