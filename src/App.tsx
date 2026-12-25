/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './lib/authContext';
import { LandingPage } from './pages/LandingPage';
import { AuthPages } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { AdminPage } from './pages/AdminPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { CommunityPage } from './pages/CommunityPage';
import { HelpCenterPage } from './pages/HelpCenterPage';
import { HelpCenterAdminPage } from './pages/HelpCenterAdminPage';

function AdminRouteGuard({ user, loading, onNavigate }: { user: ReturnType<typeof useAuth>['user']; loading: boolean; onNavigate: (path: string) => void }) {
  const isOwnerOrAdmin = Boolean(user?.hasOwnerBadge);
  useEffect(() => { if (!loading && !isOwnerOrAdmin) onNavigate('/dashboard'); }, [isOwnerOrAdmin, loading, onNavigate]);
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-[#080808] text-sm text-[#9EA6B5]">Restoring session...</div>;
  if (!user) return <AuthPages mode="login" onNavigate={onNavigate} />;
  if (!isOwnerOrAdmin) return <DashboardPage onNavigate={onNavigate} />;
  return <AdminPage onNavigate={onNavigate} />;
}

function AppRouter() {
  const { user, loading } = useAuth();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  useEffect(() => { const onPopState = () => setPathname(window.location.pathname || '/'); window.addEventListener('popstate', onPopState); return () => window.removeEventListener('popstate', onPopState); }, []);
  const navigate = useCallback((target: string) => { window.history.pushState({}, '', target); setPathname(target.split('?')[0] || '/'); window.scrollTo(0, 0); }, []);
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/help' || normalized.startsWith('/help/')) return <HelpCenterPage onNavigate={navigate} />;
  if (normalized === '/admin/help-center') return <HelpCenterAdminPage onNavigate={navigate} />;
  if (normalized === '/app') return <CommunityPage onNavigate={navigate} />;
  if (normalized === '/') return <LandingPage onNavigate={navigate} />;
  if (normalized === '/login') { if (!loading && user) return <DashboardPage onNavigate={navigate} />; return <AuthPages mode="login" onNavigate={navigate} />; }
  if (normalized === '/register') { if (!loading && user) return <DashboardPage onNavigate={navigate} />; return <AuthPages mode="register" onNavigate={navigate} />; }
  if (normalized === '/verify-email') return <AuthPages mode="verify-email" onNavigate={navigate} />;
  if (normalized === '/forgot-password') return <AuthPages mode="forgot-password" onNavigate={navigate} />;
  if (normalized === '/reset-password') return <AuthPages mode="reset-password" onNavigate={navigate} />;
  if (normalized === '/admin') return <AdminRouteGuard user={user} loading={loading} onNavigate={navigate} />;
  if (normalized === '/dashboard') { if (loading) return <div className="flex min-h-screen items-center justify-center bg-[#080808] text-sm text-[#9EA6B5]">Restoring session...</div>; if (!user) return <AuthPages mode="login" onNavigate={navigate} />; return <DashboardPage onNavigate={navigate} />; }
  const rawSlug = normalized.slice(1).split('/')[0];
  const handle = rawSlug.startsWith('@') ? rawSlug.slice(1) : rawSlug;
  return <PublicProfilePage username={handle} onNavigate={navigate} />;
}

export default function App() { return <AuthProvider><AppRouter /></AuthProvider>; }
