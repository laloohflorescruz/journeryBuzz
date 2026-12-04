import { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AnalyticsTracker from './components/AnalyticsTracker';
import CookieBanner from './components/CookieBanner';
import Sidebar from './components/Sidebar';
import Icon from './components/Icon';
import Footer from './components/Footer';
import Login from './pages/Login';
import { ForgotPassword, ResetPassword } from './pages/PasswordReset';
import Dashboard from './pages/Dashboard';
import CityTours from './pages/CityTours';
import Hospedajes from './pages/Hospedajes';
import Restaurantes from './pages/Restaurantes';
import PublicProfile from './pages/PublicProfile';
import Coupons from './pages/Coupons';
import ServiceRequests from './pages/ServiceRequests';
import ServiceCatalog from './pages/ServiceCatalog';
import RentACar from './pages/RentACar';
import AgenciasAlquiler from './pages/AgenciasAlquiler';
import ServiciosTransporte from './pages/ServiciosTransporte';
import Tours from './pages/Tours';
import Itineraries from './pages/Itineraries';
import Reservations from './pages/Reservations';
import Payments from './pages/Payments';
import Reviews from './pages/Reviews';
import ReviewsByTours from './pages/ReviewsByTours';
import Participants from './pages/Participants';
import POIs from './pages/POIs';
import Destinations from './pages/Destinations';

function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { i18n } = useTranslation();
  const toggleLanguage = () => i18n.changeLanguage(i18n.language === 'es' ? 'en' : 'es');

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sidebar fijo (escritorio) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden lg:block">
        <Sidebar />
      </aside>

      {/* Drawer (móvil) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 shadow-xl">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      {/* Contenido: columna a pantalla completa para que el pie quede siempre
          abajo aunque la página tenga poco contenido. */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur md:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
            aria-label="Abrir menú"
          >
            <Icon name="menu" className="h-6 w-6" />
          </button>
          <span className="text-sm font-semibold text-slate-900">Backpacking Buzz</span>
          <button
            onClick={toggleLanguage}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            <Icon name="globe" className="h-4 w-4" /> {i18n.language === 'es' ? 'ES' : 'EN'}
          </button>
        </header>

        <main className="flex-1 p-4 md:p-6">
          {children}
        </main>
        <Footer />
      </div>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AnalyticsTracker />
        <CookieBanner />
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Protegidas por permiso RBAC (ver src/lib/nav.ts, códigos de la API) */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout><Dashboard /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/hospedajes"
            element={
              <ProtectedRoute requirePermission="accommodation:view">
                <AppLayout><Hospedajes /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/restaurantes"
            element={
              <ProtectedRoute requirePermission="restaurant:view">
                <AppLayout><Restaurantes /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/tours"
            element={
              <ProtectedRoute requirePermission="tour:view">
                <AppLayout><Tours /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/city-tours"
            element={
              <ProtectedRoute requirePermission="tour:view">
                <AppLayout><CityTours /></AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Gestión de flota. El aislamiento por empresa lo aplica la API. */}
          <Route
            path="/rent-a-car"
            element={
              <ProtectedRoute requirePermission="vehicle:view">
                <AppLayout><RentACar /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/rental-agencies"
            element={
              <ProtectedRoute requirePermission="vehicle:view">
                <AppLayout><AgenciasAlquiler /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/transport-services"
            element={
              <ProtectedRoute requirePermission="vehicle:view">
                <AppLayout><ServiciosTransporte /></AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Ruta antigua unificada en /tours */}
          <Route path="/poi-tours" element={<Navigate to="/tours" replace />} />
          <Route
            path="/itineraries"
            element={
              <ProtectedRoute requirePermission="tour:view">
                <AppLayout><Itineraries /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/reservations"
            element={
              <ProtectedRoute requirePermission="booking:view">
                <AppLayout><Reservations /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/payments"
            element={
              <ProtectedRoute requirePermission="payment:view">
                <AppLayout><Payments /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/reviews"
            element={
              <ProtectedRoute requirePermission="review:view">
                <AppLayout><Reviews /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/reviews-by-tours"
            element={
              <ProtectedRoute requirePermission="review:view">
                <AppLayout><ReviewsByTours /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests"
            element={
              <ProtectedRoute requirePermission="booking:view">
                <AppLayout><ServiceRequests /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route path="/services" element={<ProtectedRoute><AppLayout><ServiceCatalog /></AppLayout></ProtectedRoute>} />
          <Route
            path="/coupons"
            element={
              <ProtectedRoute requirePermission="tour:view">
                <AppLayout><Coupons /></AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/participants"
            element={
              <ProtectedRoute requirePermission="booking:view">
                <AppLayout><Participants /></AppLayout>
              </ProtectedRoute>
            }
          />

          {/* Catálogo global e identidad (superadmin). El acceso lo aplica
              ProtectedRoute: buzz es superadmin-only. */}
          <Route path="/public-profile" element={<ProtectedRoute><AppLayout><PublicProfile /></AppLayout></ProtectedRoute>} />
          <Route path="/pois" element={<ProtectedRoute><AppLayout><POIs /></AppLayout></ProtectedRoute>} />
          <Route path="/destinations" element={<ProtectedRoute><AppLayout><Destinations /></AppLayout></ProtectedRoute>} />
          {/* Catálogo global e identidad (geografía, categorías, actividades,
              usuarios, roles) se gestionan en el panel admin: aquí se retiran y
              las URLs antiguas vuelven al inicio. */}
          <Route path="/geography" element={<Navigate to="/" replace />} />
          <Route path="/categories" element={<Navigate to="/" replace />} />
          <Route path="/activities" element={<Navigate to="/" replace />} />
          <Route path="/users" element={<Navigate to="/" replace />} />
          <Route path="/roles" element={<Navigate to="/" replace />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
