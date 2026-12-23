// Next.js settings for the MarketLens web app.
//
// The browser only ever talks to this app (http://localhost:3000). Requests to /api/... and /webhook/...
// are forwarded ("rewritten") to the Python backend, so the browser never needs the backend's address
// and there are no cross-site (CORS) problems. Set BACKEND_URL in frontend/.env.local to change it.
import path from "node:path";
import { fileURLToPath } from "node:url";

const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const HERE = path.dirname(fileURLToPath(import.meta.url));     // the frontend/ folder

/** @type {import('next').NextConfig} */
const nextConfig = {
  // where the build goes; the browser tests build into .next-e2e, so they never replace your own build
  distDir: process.env.NEXT_DIST_DIR || ".next",

  // Tailwind CSS through Turbopack (made by create-next-app)
  turbopack: {
    root: HERE,          // this folder is the project (not a stray package-lock.json higher up)
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  // Opening the app (http://localhost:3000/) shows the 3D tour of the project. The dashboard with the 12 modules
  // is at /modules (the tour's "Open Modules →" button). Redirects run before proxy.js, so the tour needs no login.
  async redirects() {
    return [{ source: "/", destination: "/explore", permanent: false }];
  },

  // Forward the API and webhook addresses to python -m marketlens.api
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
      { source: "/webhook/:path*", destination: `${BACKEND_URL}/webhook/:path*` },
    ];
  },
};

export default nextConfig;
