// The one-time codes emailed to confirm an address or reset a password.
// Shared by the server (src/lib/auth.ts, src/server/auth-emails.ts) and the forms.

export const CODE_LENGTH = 6;
/** How long a code stays valid. */
export const CODE_TTL_MINUTES = 10;
