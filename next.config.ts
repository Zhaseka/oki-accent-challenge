import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Шрифты для OG-карточки читаются с диска, их нужно положить в серверную функцию.
  outputFileTracingIncludes: { "/api/og": ["./assets/fonts/**"] },
};

export default nextConfig;
