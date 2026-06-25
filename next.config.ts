
import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    // Cho phép các origin từ Firebase Studio để tránh lỗi CORS trong môi trường phát triển
    allowedDevOrigins: [
      '*.cloudworkstations.dev',
      '*.firebase-studio.dev',
      'localhost:9002'
    ]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**', // Cho phép tất cả các domain để người dùng dán link ảnh từ bất kỳ đâu
      },
    ],
  },
};

export default nextConfig;
