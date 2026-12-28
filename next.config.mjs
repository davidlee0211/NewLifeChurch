/** @type {import('next').NextConfig} */
const nextConfig = {
  // 파일 이름에 번호가 있어 바뀌지 않는다
  headers: async () => [{ source: "/fonts/:file*.woff2", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }],
  // webpack 캐시 비활성화 (OneDrive 동기화 충돌 방지)
  webpack: (config, { dev }) => {
    if (dev) {
      config.cache = false;
    }
    return config;
  },
};

export default nextConfig;
