import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { AppProvider, useApp } from './context/AppContext'
import Layout from './components/Layout'
import PageTransition from './components/PageTransition'
import Dashboard from './pages/Dashboard'
import AlertManagement from './pages/AlertManagement'
import AlertDetail from './pages/AlertDetail'
import PatientList from './pages/PatientList'
import Login from './pages/Login'
import Settings from './pages/Settings'
import AdminPanel from './pages/AdminPanel'
import ToastContainer from './components/Toast'
import { useDataSync } from './hooks/useDataSync'

function AppRoutes() {
  const { state } = useApp()
  const location = useLocation()

  // Start polling data every 5 seconds
  useDataSync(5000)

  if (!state.isAuthenticated) {
    return <Login />
  }

  return (
    <>
      <Layout>
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<PageTransition><PatientList /></PageTransition>} />
            <Route path="/patients" element={<Navigate to="/" replace />} />
            <Route path="/patients/:id" element={<PageTransition><Dashboard /></PageTransition>} />
            <Route path="/alerts" element={<PageTransition><AlertManagement /></PageTransition>} />
            <Route path="/alerts/:id" element={<PageTransition><AlertDetail /></PageTransition>} />
            <Route path="/settings" element={<PageTransition><Settings /></PageTransition>} />
            <Route path="/admin" element={<PageTransition><AdminPanel /></PageTransition>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AnimatePresence>
      </Layout>
      <ToastContainer />
    </>
  )
}

function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  )
}

export default App
