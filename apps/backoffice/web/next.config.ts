import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const api = new URL(process.env.BACKOFFICE_API_URL || 'http://127.0.0.1:9095');
if (
  !['http:', 'https:'].includes(api.protocol) ||
  api.username ||
  api.password ||
  api.pathname !== '/' ||
  api.search ||
  api.hash
) {
  throw new Error('BACKOFFICE_API_URL must be an HTTP or HTTPS origin.');
}

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../../../', import.meta.url)),
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  transpilePackages: [
    '@wagerweave/contracts',
    '@wagerweave/plinko-frontend',
    '@wagerweave/spire-frontend',
    '@wagerweave/wheel-frontend',
  ],
  async rewrites() {
    return [
      {
        source: '/api/backoffice/:path*',
        destination: `${api.origin}/api/backoffice/:path*`,
      },
    ];
  },
};

export default config;
