import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "X-Frame-Options", value: "DENY" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  allowedDevOrigins: ["*.run.app"],
  experimental: {
    serverActions: {
      allowedOrigins: ["**.run.app", "localhost:3000", "127.0.0.1:3000"],
      bodySizeLimit: "6mb",
    },
  },
  webpack: (config, { dev, isServer, webpack }) => {
    if (dev && !isServer) {
      type RuntimeSet = Set<string>;
      type Compilation = {
        hooks: {
          additionalTreeRuntimeRequirements: {
            tap: (name: string, fn: (_chunk: unknown, set: RuntimeSet) => void) => void;
          };
        };
      };
      type CompilerLike = {
        hooks: {
          thisCompilation: {
            tap: (name: string, fn: (compilation: Compilation) => void) => void;
          };
        };
      };

      config.plugins.push({
        apply(compiler: CompilerLike) {
          compiler.hooks.thisCompilation.tap(
            "BizstorerifyClientInteropRuntime",
            (compilation) => {
              compilation.hooks.additionalTreeRuntimeRequirements.tap(
                "BizstorerifyClientInteropRuntime",
                (_chunk, runtimeRequirements) => {
                  runtimeRequirements.add(webpack.RuntimeGlobals.compatGetDefaultExport);
                  runtimeRequirements.add(webpack.RuntimeGlobals.definePropertyGetters);
                  runtimeRequirements.add(webpack.RuntimeGlobals.makeNamespaceObject);
                  runtimeRequirements.add(webpack.RuntimeGlobals.createFakeNamespaceObject);
                },
              );
            },
          );
        },
      });
    }
    return config;
  },
  images: {
    unoptimized: false,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
