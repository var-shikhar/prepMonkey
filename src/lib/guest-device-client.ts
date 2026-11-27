// Client half of the guest-device plugin (src/lib/guest-device.ts): adds authClient.guest.start().

import type { BetterAuthClientPlugin } from 'better-auth';
import type { guestDevice } from './guest-device';

export const guestDeviceClient = () =>
  ({
    id: 'guest-device',
    $InferServerPlugin: {} as ReturnType<typeof guestDevice>,
    pathMethods: { '/guest/start': 'POST' },
    // Tell useSession() the session changed, as /sign-in/anonymous does.
    atomListeners: [{ matcher: (path: string) => path === '/guest/start', signal: '$sessionSignal' }],
  }) satisfies BetterAuthClientPlugin;
