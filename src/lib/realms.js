/**
 * The two authentication realms, mirroring `REALM` in
 * backend/src/services/token.service.js. They are string constants rather than
 * booleans so a value read from a token is compared against a name, not
 * inferred from the absence of something else.
 *
 * Kept out of auth-context.jsx so that file exports only components and stays
 * fast-refresh friendly.
 */
export const REALM = Object.freeze({
  ADMIN: 'ADMIN_STAFF',
  TENANT: 'TENANT_USER',
});
