import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import Layout from './components/Layout'
import { RutaAdmin, RutaProtegida } from './components/Rutas'
import Existencias from './pages/Existencias'
import Historial from './pages/Historial'
import Locales from './pages/Locales'
import Login from './pages/Login'
import Productos from './pages/Productos'
import Vender from './pages/Vender'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RutaProtegida />}>
            <Route element={<Layout />}>
              <Route index element={<Navigate to="/vender" replace />} />
              <Route path="/vender" element={<Vender />} />
              <Route path="/existencias" element={<Existencias />} />
              <Route path="/historial" element={<Historial />} />
              <Route path="/productos" element={<Productos />} />
              <Route element={<RutaAdmin />}>
                <Route path="/locales" element={<Locales />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/vender" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
