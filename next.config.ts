import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Шрифты и коты для OG-карточки читаются с диска, их нужно положить в серверную функцию.
  outputFileTracingIncludes: { "/api/og": ["./assets/**"] },
};

export default nextConfig;
