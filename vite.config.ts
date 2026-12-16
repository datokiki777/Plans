/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt", // never auto-reloads silently; app shows its own update prompt (see app/providers/PwaUpdateProvider)
      injectRegister: null, // we register the SW ourselves so we control the update-prompt UX
      workbox: {
        // Precache only the built app shell (JS/CSS/HTML/icons). Business data lives in
        // IndexedDB and must never be part of the service worker cache - see ARCHITECTURE.md §7.
        // "mjs" added for pdfjs-dist's worker script (features/auftrag-parser) -
        // without it the lazily-loaded worker file is served but never
        // precached, so offline would briefly break the PDF parser page.
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,ico,webmanifest}"],
        // pdf.js's own worker build is ~1.3MB (the biggest single asset in
        // the app by far) - the default 2MB-per-file precache limit is
        // close enough to that to be worth raising explicitly.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: false, // do not take control immediately; avoids surprising an open tab mid-session
        skipWaiting: false, // update is applied only when the user confirms via the update prompt
        // Bump this number to force every client onto a fresh update check,
        // even ones that already dismissed an earlier update prompt - it
        // changes sw.js's own bytes, so the browser's periodic byte-diff
        // check finds a genuinely new service worker again.
        cacheId: "plans-v2-100"
      },
      manifest: {
        name: "Plans",
        short_name: "Plans",
        description: "Georgian work-order, loading, and worker-tracking tool.",
        display: "standalone",
        background_color: "#f6f8f7",
        theme_color: "#1d3fa0",
        orientation: "portrait",
        lang: "ka",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      devOptions: {
        enabled: false // keep the SW out of the way during `npm run dev`
      }
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src")
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/tests/setup.ts"]
  }
});
