import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { useAuth, useUser } from './auth/auth-context';
import { AuthProvider } from './auth/AuthProvider';
import { SandboxBanner } from './components/SandboxBanner';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { StatusPage } from './pages/StatusPage';
import { UsersPage } from './pages/UsersPage';
import { AppShell } from './shell/AppShell';

function SignedIn() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  return user ? <AppShell /> : <Navigate to="/entrar" replace state={{ from: pathname }} />;
}

function SignedOut() {
  const { user } = useAuth();
  const { state } = useLocation();
  return user ? <Navigate to={state?.from ?? '/'} replace /> : <AuthPage />;
}

/** Só esconde a tela: quem de fato bloqueia é a API. */
function AdminOnly() {
  return useUser().role === 'administrator' ? <Outlet /> : <Navigate to="/" replace />;
}

function WithSession() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-dvh flex-col">
        <SandboxBanner />
        <Routes>
          {/* Fora da sessão: precisa abrir mesmo com a API fora do ar. */}
          <Route path="/status" element={<StatusPage />} />
          <Route element={<WithSession />}>
            <Route element={<SignedOut />}>
              <Route path="/entrar" element={null} />
              <Route path="/criar-conta" element={null} />
            </Route>
            <Route element={<SignedIn />}>
              <Route index element={<HomePage />} />
              <Route element={<AdminOnly />}>
                <Route path="/usuarios" element={<UsersPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </div>
    </BrowserRouter>
  );
}
