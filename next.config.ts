import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Enables `forbidden()` / `unauthorized()` + forbidden.tsx for authorization interrupts.
    authInterrupts: true,
  },
};

export default nextConfig;
