import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // archivos estáticos para Firebase Hosting (la parte de servidor está en functions/)
  output: "export",
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
