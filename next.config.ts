import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Production builds must not overwrite the running dev server's chunks.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  // TypeScript build errors now block the build (the type gate is re-enabled).
  typescript: {
    ignoreBuildErrors: false,
  },
  transpilePackages: ['lucide-react'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
    ],
  },
};

export default nextConfig;
