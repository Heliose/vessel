/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@vessel/shared", "@vessel/persona", "@vessel/three-d"],
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};
export default nextConfig;
