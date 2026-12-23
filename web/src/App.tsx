import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router';
import { AppProviders } from '@/contexts/AppProviders';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { BusinessPage } from '@/pages/BusinessPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SavedPage } from '@/pages/SavedPage';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ServiceNotice } from '@/components/support/ServiceNotice';
import { PrivacyPage } from '@/pages/legal/PrivacyPage';
import { TermsPage } from '@/pages/legal/TermsPage';
import { HomePage } from '@/pages/HomePage';
import { useEffect } from 'react';
import { PRESENCE_EVERY_MS, pingActivity, pingPresence } from '@/lib/activity';

/** Pages with a map load mapbox-gl (~1.6 MB) only when opened, so the homepage and other light pages stay fast. */
const page = (load: () => Promise<Record<string, unknown>>, name: string) => async () => ({ Component: (await load())[name] as React.ComponentType });

const router = createBrowserRouter([
  // Public homepage; the map app stays at "/" (installed apps, ?tempat= links, convoy invites)
  { path: '/home', element: <HomePage />, errorElement: <ErrorBoundary /> },
  { path: '/privacy', element: <PrivacyPage />, errorElement: <ErrorBoundary /> },
  { path: '/terms', element: <TermsPage />, errorElement: <ErrorBoundary /> },
  // JalanGo Ride pilot: driver applications (no map, loads fast from an ad)
  { path: '/pemandu', lazy: page(() => import('@/pages/DriverApplyPage'), 'DriverApplyPage'), errorElement: <ErrorBoundary /> },
  // Seasonal guides (search engines, Facebook groups)
  { path: '/cuti-sekolah', lazy: page(() => import('@/pages/guides/GuidePage'), 'CutiSekolahPage'), errorElement: <ErrorBoundary /> },
  { path: '/banjir', lazy: page(() => import('@/pages/guides/GuidePage'), 'BanjirPage'), errorElement: <ErrorBoundary /> },
  { path: '/admin', lazy: page(() => import('@/pages/AdminPage'), 'AdminPage'), errorElement: <ErrorBoundary /> },
  { path: '/live/:token', lazy: page(() => import('@/pages/LiveViewPage'), 'LiveViewPage'), errorElement: <ErrorBoundary /> },
  // Ride-hailing prototype for investors: demo only, nothing is booked or stored
  { path: '/demo/ride', lazy: page(() => import('@/pages/RideDemoPage'), 'RideDemoPage'), errorElement: <ErrorBoundary /> },
  { path: '/demo/driver', lazy: page(() => import('@/pages/DriverDemoPage'), 'DriverDemoPage'), errorElement: <ErrorBoundary /> },
  { path: '/convoy/:code', element: <ConvoyInvite /> },
  {
    // the app's map is the backdrop of every page in this layout
    lazy: page(() => import('@/layouts/AppLayout'), 'AppLayout'),
    errorElement: <ErrorBoundary />,
    children: [
      { index: true, lazy: page(() => import('@/pages/MapPage'), 'MapPage') },
      { path: 'explore', lazy: page(() => import('@/pages/ExplorePage'), 'ExplorePage') },
      { path: 'sewa', lazy: page(() => import('@/pages/SewaPage'), 'SewaPage') },
      { path: 'sewa/:id', lazy: page(() => import('@/pages/ListingPage'), 'ListingPage') },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'saved', element: <SavedPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'business', element: <BusinessPage /> },
      { path: 'business/listings/:id', lazy: page(() => import('@/pages/ListingEditorPage'), 'ListingEditorPage') },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

/** Invite links open the map with the join sheet pre-filled. */
function ConvoyInvite() {
  const { code = '' } = useParams();
  return <Navigate to={`/?convoy=${encodeURIComponent(code)}`} replace />;
}

export function App() {
  // Anonymous daily check-in for the admin statistics (also when the app comes back on a new day)
  useEffect(() => {
    pingActivity();
    pingPresence();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      pingActivity();
      pingPresence();
    };
    document.addEventListener('visibilitychange', onVisible);
    // "Sekarang" in Admin › Statistik: who has the app open / is navigating right now
    const timer = window.setInterval(pingPresence, PRESENCE_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, []);
  return (
    <AppProviders>
      <RouterProvider router={router} />
      <ServiceNotice />
    </AppProviders>
  );
}
