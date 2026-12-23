import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import type { Role } from './api';
import { useAuth, useUser } from './auth/auth-context';
import { AuthProvider } from './auth/AuthProvider';
import { SandboxBanner } from './components/SandboxBanner';
import { CustomerPage } from './customers/CustomerPage';
import { CustomersPage } from './customers/CustomersPage';
import { InvoicePage } from './invoices/InvoicePage';
import { InvoicesPage } from './invoices/InvoicesPage';
import { NewInvoicePage } from './invoices/NewInvoicePage';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { StatusPage } from './pages/StatusPage';
import { UsersPage } from './pages/UsersPage';
import { ProductsPage } from './products/ProductsPage';
import { AppShell } from './shell/AppShell';
import { WebhooksPage } from './webhooks/WebhooksPage';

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
function Only({ roles }: { roles: Role[] }) {
  return roles.includes(useUser().role) ? <Outlet /> : <Navigate to="/" replace />;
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
              <Route path="/clientes" element={<CustomersPage />} />
              <Route path="/clientes/:id" element={<CustomerPage />} />
              <Route path="/produtos" element={<ProductsPage />} />
              <Route path="/cobrancas" element={<InvoicesPage />} />
              <Route path="/cobrancas/:id" element={<InvoicePage />} />
              <Route element={<Only roles={['administrator', 'operator']} />}>
                <Route path="/cobrancas/nova" element={<NewInvoicePage />} />
              </Route>
              <Route element={<Only roles={['administrator']} />}>
                <Route path="/usuarios" element={<UsersPage />} />
                <Route path="/webhooks" element={<WebhooksPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </div>
    </BrowserRouter>
  );
}
