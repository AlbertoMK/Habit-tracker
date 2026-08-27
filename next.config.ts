import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "standalone" produces a minimal, self-contained server bundle in .next/standalone
  // (only the files/deps actually needed at runtime), which is what the Dockerfile copies
  // into the final image. This keeps the Docker image small and avoids shipping the full
  // node_modules tree or dev dependencies — important for a Raspberry Pi deployment.
  output: "standalone",
  // @libsql/client resolves its native binary (e.g. @libsql/linux-arm64-musl) via a
  // platform-dependent require() at runtime, which Next.js's output file tracer does not
  // reliably detect statically. Without this, the standalone bundle is missing the native
  // module and the app crashes on startup inside Docker with a MODULE_NOT_FOUND error.
  // Explicitly force-include both packages so the correct prebuilt binary always ships.
  outputFileTracingIncludes: {
    "*": ["./node_modules/libsql/**", "./node_modules/@libsql/**"],
  },
};

export default nextConfig;
