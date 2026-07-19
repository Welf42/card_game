import { createAuthClient } from "better-auth/react";

// No baseURL/basePath override needed: the server mounts Better Auth at the
// default "/api/auth", and the app is same-origin (served through nginx),
// so the client's own default already matches.
export const authClient = createAuthClient();
