import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { MotionConfig, motion } from 'framer-motion'
import { TopBar } from './components/TopBar'
import { AuthProvider } from './context/AuthContext'
import { ModeProvider } from './context/ModeContext'
import { About } from './pages/About'
import { AquaTrace } from './pages/AquaTrace'
import { Map3D } from './pages/Map3D'
import { MethaneMap } from './pages/MethaneMap'
import { MineRegen } from './pages/MineRegen'
import { Optimise } from './pages/Optimise'
import { Overview } from './pages/Overview'
import { TerraScan } from './pages/TerraScan'
import { Welcome } from './pages/Welcome'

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
      <ModeProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Welcome />} />
            <Route path="/overview" element={<Layout><Overview /></Layout>} />
            <Route path="/aquatrace" element={<Layout><AquaTrace /></Layout>} />
            <Route path="/methanemap" element={<Layout><MethaneMap /></Layout>} />
            <Route path="/mineregen" element={<Layout><MineRegen /></Layout>} />
            <Route path="/optimise" element={<Layout><Optimise /></Layout>} />
            <Route path="/terrascan" element={<Layout><TerraScan /></Layout>} />
            <Route path="/map3d" element={<Layout><Map3D /></Layout>} />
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
    </AuthProvider>
    </MotionConfig>
  )
}
