const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() ?? '';
const normalizedBasePath =
  rawBasePath && rawBasePath !== '/' ? rawBasePath.replace(/\/+$/, '') : '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  ...(normalizedBasePath ? { basePath: normalizedBasePath } : {}),
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  typescript: {
    tsconfigPath: './tsconfig.client.json',
  },
};

export default nextConfig;
