import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { LoadingState } from '@/components/ui/states.jsx';
import { useAuth } from '@/lib/auth-context.jsx';
import { REALM } from '@/lib/realms.js';

/**
 * Route guard for a realm.
 *
 * This is a **usability** control, not a security one: the API enforces access
 * on every request, and a determined visitor can render any component they
 * like. What this prevents is a signed-out user staring at an empty dashboard
 * full of failed requests, and a tenant user seeing admin navigation that would
 * 401 on every click.
 *
 * The `loading` state matters. On a page reload the provider is mid-silent-
 * refresh and there is briefly no session; redirecting then would sign the user
 * out on every refresh.
 */
/** Phase 40.3 for staff; 40.8 for workspace members an Owner set up with a password. */
const CHANGE_PASSWORD_PATH = { [REALM.ADMIN]: '/admin/change-password', [REALM.TENANT]: '/app/change-password' };

export function ProtectedRoute({ realm }) {
  const { status, realm: currentRealm, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <LoadingState className="min-h-dvh" label="Restoring your session…" />;
  }

  const loginPath = realm === REALM.ADMIN ? '/admin/login' : '/login';

  if (status !== 'authenticated') {
    // `from` is carried so the user lands where they were going, not on a
    // generic home page, once they have signed in.
    return <Navigate to={loginPath} replace state={{ from: location.pathname }} />;
  }

  if (currentRealm !== realm) {
    // Signed in, but to the other portal. Send them to their own home rather
    // than to a login form they are already past.
    return <Navigate to={currentRealm === REALM.ADMIN ? '/admin' : '/app'} replace />;
  }

  // Phase 40.3: a temporary password opens nothing but the form to replace it
  // (the API refuses everything else too, with PASSWORD_CHANGE_REQUIRED).
  const changePath = CHANGE_PASSWORD_PATH[realm];
  if (changePath && user?.mustChangePassword && location.pathname !== changePath) {
    return <Navigate to={changePath} replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
