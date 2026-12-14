'use client';

import { createAuthClient } from 'better-auth/react';
import { anonymousClient, emailOTPClient, inferAdditionalFields } from 'better-auth/client/plugins';
import type { auth } from '@/lib/auth';
import { guestDeviceClient } from '@/lib/guest-device-client';

export const authClient = createAuthClient({
  plugins: [anonymousClient(), guestDeviceClient(), emailOTPClient(), inferAdditionalFields<typeof auth>()],
});

export const { useSession, signIn, signUp, signOut } = authClient;
