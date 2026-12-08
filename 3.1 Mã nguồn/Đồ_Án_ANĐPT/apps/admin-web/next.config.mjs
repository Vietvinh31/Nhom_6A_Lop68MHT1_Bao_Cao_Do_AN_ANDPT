import path from 'node:path';
export default {
  devIndicators: false,
  output: 'standalone',
  outputFileTracingRoot: path.resolve('../..'),
  allowedDevOrigins: ['localhost', '127.0.0.1'],
  async rewrites() {
    return [
      {
        source: '/api/:path((?!v1/admin/(?:episodes|security/investigations)/[^/]+/upload/?$).*)',
        destination: (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000') + '/api/:path*',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};
