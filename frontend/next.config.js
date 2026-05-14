/** @type {import('next').NextConfig} */
const nextConfig = {
  // Proxy /api/generate to the Flask backend so the browser sees same-origin
  // requests (no CORS preflight) and we don't need to bake the backend URL
  // into the client.
  async rewrites() {
    const backend = process.env.BACKEND_URL || 'http://127.0.0.1:5000';
    return [
      { source: '/api/generate', destination: `${backend}/generate` },
      { source: '/api/health',   destination: `${backend}/health`   },
    ];
  },
};

module.exports = nextConfig;
