const path = require('node:path');
const createNextIntlPlugin = require('next-intl/plugin');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Docker: .next/standalone holds a server with only the files it uses (see Dockerfile).
  output: 'standalone',
  // pnpm workspace: trace dependencies from the workspace root.
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@ferza/shared'],
  images: {
    // images.domains is deprecated; remotePatterns also pins the protocol.
    remotePatterns: [{ protocol: 'https', hostname: 'cdn.ferza.dz' }],
  },
};

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

module.exports = withNextIntl(nextConfig);
