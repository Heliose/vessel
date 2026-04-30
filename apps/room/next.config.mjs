/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The shared/persona/three-d packages live in this monorepo and ship as TS source — Next must
  // transpile them rather than expect prebuilt JS.
  transpilePackages: ["@vessel/shared", "@vessel/persona", "@vessel/three-d"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};
export default nextConfig;
