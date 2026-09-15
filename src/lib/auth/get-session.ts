import "server-only";

import { headers } from "next/headers";
import { cache } from "react";

import { auth } from "./auth";

/** Request-memoized session lookup. Returns null when unauthenticated. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});
