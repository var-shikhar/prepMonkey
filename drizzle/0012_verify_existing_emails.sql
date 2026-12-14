-- Email + password accounts now confirm their address with a code before they
-- can sign in. Accounts made before that are trusted as they are, so their
-- owners aren't asked for a code. Guests (made-up addresses) stay unconfirmed.
UPDATE "user" SET "email_verified" = true WHERE "email_verified" = false AND "is_anonymous" IS NOT TRUE;
