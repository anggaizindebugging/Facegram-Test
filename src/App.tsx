import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { AuthPage } from './pages/AuthPage';
import { FeedPage } from './pages/FeedPage';
import { ExplorePage } from './pages/ExplorePage';
import { UploadPostPage } from './pages/UploadPostPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReferencePage } from './pages/ReferencePage';

function RequireAuth({ children }: { children: ReactNode }) {
  const { authReady, isAuthenticated } = useAuth();
  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center text-sm text-slate-500">
        Memuat sesi Facegram...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  const { authReady, isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              !authReady ? (
                <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center text-sm text-slate-500">
                  Memuat sesi Facegram...
                </div>
              ) : (
                <Navigate to={isAuthenticated ? '/feed' : '/auth'} replace />
              )
            }
          />
          <Route
            path="/auth"
            element={isAuthenticated ? <Navigate to="/feed" replace /> : <AuthPage />}
          />
          <Route
            path="/feed"
            element={
              <RequireAuth>
                <FeedPage />
              </RequireAuth>
            }
          />
          <Route
            path="/explore"
            element={
              <RequireAuth>
                <ExplorePage />
              </RequireAuth>
            }
          />
          <Route
            path="/upload"
            element={
              <RequireAuth>
                <UploadPostPage />
              </RequireAuth>
            }
          />
          <Route
            path="/profile/:username"
            element={
              <RequireAuth>
                <ProfilePage />
              </RequireAuth>
            }
          />
          <Route path="/reference" element={<ReferencePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <footer className="border-t border-slate-200 bg-white py-5 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Facegram · Referensi Praktik Web Technologies LKS SMK 2025</span>
          <span>Cloud Firestore · Firebase Auth · React Router · ER Diagram</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
