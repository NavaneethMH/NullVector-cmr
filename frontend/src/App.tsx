import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { MotionConfig, motion } from 'framer-motion'
import { TopBar } from './components/TopBar'
import { ProtectedRoute } from './components/ProtectedRoute'
import { LoadingState } from './components/States'
import { AuthProvider } from './context/AuthContext'
import { ModeProvider } from './context/ModeContext'
import { RegionProvider } from './context/RegionContext'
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
  return (
    <div className="min-h-screen bg-slate-50">
      <TopBar />
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        {children}
      </motion.div>
    </div>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
      <RegionProvider>
      <ModeProvider>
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
                <div className="max-w-lg mx-auto p-8 text-center space-y-3">
                  <h1 className="text-xl font-bold">Page not found</h1>
                  <Link to="/overview" className="text-sm text-teal-700 underline">Return to Overview</Link>
                </div>
              </Layout>
            }
          />
        </Routes>
      </BrowserRouter>
    </ModeProvider>
    </RegionProvider>
    </AuthProvider>
    </MotionConfig>
  )
}
