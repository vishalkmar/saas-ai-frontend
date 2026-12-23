import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { api, setAccessToken, setSessionExpiredHandler } from './api-client.js';
import { REALM } from './realms.js';

/**
 * Session state for both realms.
 *
 * There is one provider, not one per realm, because a browser holds one session
 * at a time: the refresh cookie is scoped to `/v1/auth` and does not know which
 * portal you are on. `realm` on the session says which one you are in, and the
 * route guards compare against it.
 *
 * On mount the provider attempts a silent refresh. That is what makes a page
 * reload keep you signed in without the access token ever being written to
 * `localStorage`.
 */

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous
  const refreshTimer = useRef(null);
  /**
   * `scheduleRefresh` has to call `applySession`, and `applySession` schedules
   * the next refresh — a genuine cycle. The timer fires long after render, so
   * routing one side through a ref breaks the dependency loop without any of
   * them going stale.
   */
  const applySessionRef = useRef(null);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setSession(null);
    setStatus('anonymous');
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
  }, []);

  /**
   * Renew shortly before the token expires rather than waiting for a 401.
   * The api-client's reactive refresh is the safety net; this keeps the common
   * case from ever paying a failed request.
   */
  const scheduleRefresh = useCallback(
    (expiresIn) => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      const delay = Math.max((expiresIn - 60) * 1000, 30_000);

      refreshTimer.current = setTimeout(async () => {
        try {
          applySessionRef.current?.(await api.post('/auth/refresh', {}));
        } catch {
          clearSession();
        }
      }, delay);
    },
    [clearSession],
  );

  const applySession = useCallback(
    (payload) => {
      setAccessToken(payload.accessToken);
      setSession({
        realm: payload.realm ?? (payload.tenant ? REALM.TENANT : REALM.ADMIN),
        user: payload.user,
        tenant: payload.tenant ?? null,
        impersonatedBy: payload.impersonatedBy ?? null,
      });
      setStatus('authenticated');
      if (payload.expiresIn) scheduleRefresh(payload.expiresIn);
    },
    [scheduleRefresh],
  );

  applySessionRef.current = applySession;

  // Recover an existing session on first load.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const payload = await api.post('/auth/refresh', {});
        if (!cancelled) applySession(payload);
      } catch {
        // No cookie, or it is no longer valid — a normal first visit.
        if (!cancelled) clearSession();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  // The api-client calls this when a replayed request still comes back 401.
  useEffect(() => {
    setSessionExpiredHandler(clearSession);
    return () => setSessionExpiredHandler(null);
  }, [clearSession]);

  useEffect(() => () => refreshTimer.current && clearTimeout(refreshTimer.current), []);

  /**
   * Resolves to `null` when signed in, or to `{ requiresTwoFactor, challenge,
   * method, sentTo }` when a second step is needed (Phase 40.4; staff always
   * since the security phase) — then call `verifyTwoFactor` with the code.
   */
  const loginAdmin = useCallback(
    async (credentials) => {
      const payload = await api.post('/auth/admin/login', credentials);
      if (payload?.requiresTwoFactor) return payload;
      applySession(payload);
      return null;
    },
    [applySession],
  );

  /** The second step, for either portal. The code is checked server-side only. */
  const verifyTwoFactor = useCallback(
    async ({ realm, challenge, code }) => {
      const path = realm === REALM.ADMIN ? '/auth/admin/login/2fa' : '/auth/login/2fa';
      applySession(await api.post(path, { challenge, code }));
    },
    [applySession],
  );

  const verifyAdminTwoFactor = useCallback(
    ({ challenge, code }) => verifyTwoFactor({ realm: REALM.ADMIN, challenge, code }),
    [verifyTwoFactor],
  );

  /** Another emailed code for a sign-in in progress. Never returns the code. */
  const resendTwoFactorCode = useCallback(
    async (challenge) => (await api.post('/auth/login/2fa/resend', { challenge })).data,
    [],
  );

  const loginTenant = useCallback(
    async (credentials) => {
      const payload = await api.post('/auth/login', credentials);
      // One address can belong to several workspaces; the form asks which.
      // Or the person has two-step sign-in on (security phase).
      if (payload?.requiresTenantSelection || payload?.requiresTwoFactor) return payload;
      applySession(payload);
      return null;
    },
    [applySession],
  );

  /**
   * Phase 48.7: website sign-up. `signup` emails a code and returns
   * `{ signupId, sentTo }`; `verifySignup` takes the code, creates the
   * workspace on the Free plan and signs the owner in.
   */
  const signup = useCallback(async (form) => (await api.post('/auth/signup', form)).data, []);
  const verifySignup = useCallback(
    async ({ signupId, code }) => {
      applySession(await api.post('/auth/signup/verify', { signupId, code }));
    },
    [applySession],
  );
  const resendSignupCode = useCallback(async (signupId) => (await api.post('/auth/signup/resend', { signupId })).data, []);

  /** After a change the server reports (a new password), keep the signed-in user current. */
  const updateUser = useCallback((user) => {
    setSession((current) => (current ? { ...current, user: { ...current.user, ...user } } : current));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {});
    } finally {
      // Sign out locally even if the call failed — the user asked to leave.
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      tenant: session?.tenant ?? null,
      realm: session?.realm ?? null,
      isImpersonating: Boolean(session?.impersonatedBy),
      impersonatedBy: session?.impersonatedBy ?? null,
      loginAdmin,
      loginTenant,
      signup,
      verifySignup,
      resendSignupCode,
      verifyAdminTwoFactor,
      verifyTwoFactor,
      resendTwoFactorCode,
      logout,
      updateUser,
    }),
    [
      status,
      session,
      loginAdmin,
      loginTenant,
      signup,
      verifySignup,
      resendSignupCode,
      verifyAdminTwoFactor,
      verifyTwoFactor,
      resendTwoFactorCode,
      logout,
      updateUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/*
 * The hook ships alongside its provider on purpose: they share the private
 * context object, and splitting them would mean exporting that object just to
 * satisfy a lint rule. The cost is that editing this file does a full reload
 * instead of a hot swap, which is a fair trade for one file.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside an <AuthProvider>');
  return context;
}
