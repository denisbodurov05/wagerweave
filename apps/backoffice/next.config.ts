import type { NextConfig } from 'next';

const rgs = new URL(process.env.BACKOFFICE_RGS_URL || 'http://127.0.0.1:9090');
if (
  !['http:', 'https:'].includes(rgs.protocol) ||
  rgs.username ||
  rgs.password ||
  rgs.pathname !== '/' ||
  rgs.search ||
  rgs.hash
) {
  throw new Error('BACKOFFICE_RGS_URL must be an HTTP or HTTPS origin.');
}

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  transpilePackages: [
    '@wagerweave/contracts',
    '@wagerweave/plinko-frontend',
    '@wagerweave/spire-frontend',
  ],
  async rewrites() {
    return [
      {
        source: '/api/backoffice/:path*',
        destination: `${rgs.origin}/api/backoffice/:path*`,
      },
    ];
  },
};

export default config;
