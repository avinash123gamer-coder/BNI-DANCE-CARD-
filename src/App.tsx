import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { apiFetch } from './lib/api.ts';
import { LandingPage } from './pages/LandingPage.tsx';
import { ForgotPasswordPage, LoginPage, SignupPage } from './pages/AuthPages.tsx';
import { AuthCallbackPage } from './pages/AuthCallbackPage.tsx';
import { DashboardHome } from './pages/DashboardHome.tsx';
import { MyDanceCardPage } from './pages/MyDanceCardPage.tsx';
import { OrdersPage } from './pages/OrdersPage.tsx';
import { AccountPage } from './pages/AccountPage.tsx';
import { QuestionnairePage } from './pages/QuestionnairePage.tsx';
import { PreviewPage } from './pages/PreviewPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { PublicCardPage } from './pages/PublicCardPage.tsx';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { member, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-[#CF2030]" />
      </div>
    );
  }
  if (!member) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function TenantRouter() {
  const [resolvedSubdomain, setResolvedSubdomain] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    apiFetch<{ subdomain: string | null }>('/api/public/resolve-host', {}, { requireAuth: false })
      .then((res) => {
        if (active) setResolvedSubdomain(res.subdomain);
      })
      .catch(() => {
        if (active) setResolvedSubdomain(null);
      });
    return () => {
      active = false;
    };
  }, []);

  if (resolvedSubdomain) {
    return <PublicCardPage subdomainOverride={resolvedSubdomain} />;
  }

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/card/:subdomain" element={<PublicCardPage />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardHome />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/my-card"
        element={
          <ProtectedRoute>
            <MyDanceCardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/orders"
        element={
          <ProtectedRoute>
            <OrdersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/account"
        element={
          <ProtectedRoute>
            <AccountPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/dance-card/new"
        element={
          <ProtectedRoute>
            <QuestionnairePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/dance-card/edit/:id"
        element={
          <ProtectedRoute>
            <QuestionnairePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/dance-card/preview/:id"
        element={
          <ProtectedRoute>
            <PreviewPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/dance-card/checkout/:id"
        element={
          <ProtectedRoute>
            <CheckoutPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <TenantRouter />
      </AuthProvider>
    </BrowserRouter>
  );
}
