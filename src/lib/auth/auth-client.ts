"use client";

import { createAuthClient } from "better-auth/react";

/** Browser-side client. Only sign-in/sign-out are used; sign-up is server-only. */
export const authClient = createAuthClient();
