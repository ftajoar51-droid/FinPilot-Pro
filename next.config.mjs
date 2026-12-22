/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  output: 'export',
  images: {
    unoptimized: true,
    domains: ['localhost'],
  },
  experimental: {
    appDir: true,
  },
}

export default nextConfig
