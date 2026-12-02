import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import { registrarServiceWorker } from './lib/push'
import { TaxiAuthProvider } from './contexts/TaxiAuthContext'
import RequireAdminMaster from './components/RequireAdminMaster'
import RequireUsuarioRol from './components/RequireUsuarioRol'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import LoginAdminPage from './pages/LoginAdminPage'
import RegistroConductorPage from './pages/RegistroConductorPage'
import RecuperarPinPage from './pages/RecuperarPinPage'
import RestablecerPinPage from "./pages/RestablecerPinPage";
import TerminosPage from "./pages/TerminosPage";
import AdminDashboardPage from './pages/AdminDashboardPage'
import AdminDashboardMetricasPage from "./pages/AdminDashboardMetricasPage";
import RecolectorPage from './pages/RecolectorPage'
import ConductorPage from './pages/ConductorPage'
import MiDashboardPage from "./pages/MiDashboardPage";
import AccesoRecolectorPage from './pages/AccesoRecolectorPage'
import PerfilConductorPage from './pages/PerfilConductorPage'
import { instalarDespliegueBotones } from './lib/despliegueBotones'
import { instalarGestosPagina } from './lib/gestosPagina'
import { iniciarAjustesPlataforma } from './lib/ajustesPlataforma'
import CompuertaMantenimiento from './components/CompuertaMantenimiento'
import ManifiestoRuta from './components/ManifiestoRuta'

// Router de TaxiP. El árbol viejo (AuthProvider + CatalogPage + App.jsx
// "caja registradora") queda intacto en el repo sin importarse desde
// acá — sirve de referencia para migrar piezas del dashboard de admin
// en el siguiente paso, pero ya no es parte del flujo de rutas.
// Botones de la cabecera: en el celular se despliegan manteniendo presionado.
instalarDespliegueBotones()
// Fondo al estirar la página y deslizar para recargar (app instalada).
instalarGestosPagina()

// Avisos emergentes (Web Push) e instalación de la app.
registrarServiceWorker()
// Ajustes de la plataforma (modo mantenimiento).
iniciarAjustesPlataforma()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TaxiAuthProvider>
      <BrowserRouter>
        <ManifiestoRuta />
        <CompuertaMantenimiento>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login-admin" element={<LoginAdminPage />} />
          <Route path="/registro-conductor" element={<RegistroConductorPage />} />
          <Route path="/recuperar-pin" element={<RecuperarPinPage />} />
          <Route path="/restablecer-pin" element={<RestablecerPinPage />} />
          <Route path="/terminos" element={<TerminosPage />} />
          {/* Reputación, fase 2: página pública del conductor. */}
          <Route path="/conductores/:clave" element={<PerfilConductorPage />} />
          <Route
            path="/admin"
            element={
              <RequireAdminMaster>
                <AdminDashboardPage />
              </RequireAdminMaster>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <RequireAdminMaster>
                <AdminDashboardMetricasPage />
              </RequireAdminMaster>
            }
          />
          <Route
            path="/recolector"
            element={
              <RequireUsuarioRol rol="recolector" sinSesion={<AccesoRecolectorPage />}>
                <RecolectorPage />
              </RequireUsuarioRol>
            }
          />
          <Route
            path="/conductor"
            element={
              <RequireUsuarioRol rol="conductor">
                <ConductorPage />
              </RequireUsuarioRol>
            }
          />
          {/* Fase 11: dashboard personal del conductor y del recolector. */}
          <Route
            path="/conductor/dashboard"
            element={
              <RequireUsuarioRol rol="conductor">
                <MiDashboardPage rol="conductor" />
              </RequireUsuarioRol>
            }
          />
          <Route
            path="/recolector/dashboard"
            element={
              <RequireUsuarioRol rol="recolector" sinSesion={<AccesoRecolectorPage />}>
                <MiDashboardPage rol="recolector" />
              </RequireUsuarioRol>
            }
          />
        </Routes>
        </CompuertaMantenimiento>
      </BrowserRouter>
    </TaxiAuthProvider>
  </StrictMode>,
)
