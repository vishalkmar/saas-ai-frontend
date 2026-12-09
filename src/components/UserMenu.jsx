import { KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { useAuth } from '@/lib/auth-context.jsx';
import { REALM } from '@/lib/realms.js';

/** Signed-in identity and sign-out, shown in the console header. */
export function UserMenu() {
  const { user, tenant, realm, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const initials = `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || '?';

  async function handleLogout() {
    await logout();
    navigate(realm === REALM.ADMIN ? '/admin/login' : '/login', { replace: true });
  }

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium leading-tight text-ink">
          {user.firstName} {user.lastName}
        </p>
        <p className="text-xs leading-tight text-ink-subtle">
          {tenant ? `${tenant.name} · ${formatRole(user.role)}` : formatRole(user.role)}
        </p>
      </div>

      <span
        className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-link"
        aria-hidden="true"
      >
        {initials}
      </span>

      {/* Security phase: workspace people manage their own two-step sign-in too. */}
      <Button
        variant="ghost"
        size="sm"
        to={realm === REALM.ADMIN ? '/admin/account' : '/app/account'}
        aria-label="Account and security"
      >
        <KeyRound className="size-4" aria-hidden="true" />
      </Button>

      <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Sign out">
        <LogOut className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Sign out</span>
      </Button>
    </div>
  );
}

/**
 * A persistent, unmissable banner while an admin is viewing a customer's
 * workspace.
 *
 * Someone who forgets they are impersonating can misread a customer's data as
 * their own test account — and every read they make is attributed to a real
 * person's session. The banner is loud on purpose.
 */
export function ImpersonationBanner() {
  const { isImpersonating, impersonatedBy, tenant } = useAuth();
  if (!isImpersonating) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-warning px-4 py-2 text-sm text-ink"
    >
      <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
      <span className="font-medium">Viewing {tenant?.name ?? 'this workspace'} as an administrator</span>
      <span className="text-ink/70">
        Signed in as {impersonatedBy?.email}. Changes are disabled and this session is audit-logged.
      </span>
    </div>
  );
}

function formatRole(role) {
  return String(role ?? '')
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
