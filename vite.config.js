import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom"],
  },
  optimizeDeps: {
    include: ["react", "react-dom", "react-dom/client"],
  },
  plugins: [
    react(),
    VitePWA({
      // prompt: ไม่รีโหลดหน้าเองตอนมีเวอร์ชันใหม่ (กันฟอร์มที่กรอกค้างหาย) ให้ผู้ใช้กดอัปเดตเอง
      registerType: "prompt",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "ບັນທຶກການເຂົ້າຫາຮ້ານ",
        short_name: "ເຂົ້າຫາຮ້ານ",
        description:
          "ບັນທຶກການເຂົ້າຫາຮ້ານ ໃນພາກສະຫນາມຢຸ່ເທິງແຜນທີ່  ໃຊ້ໄດ້ເເມ້ວ່າບໍ່ມີສັນຍານອິນເຕີເນັດ",
        lang: "th",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#0a4a50",
        background_color: "#eef2f4",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        globIgnores: ["**/xlsx-*.js"], // ใช้เฉพาะ Admin ตอนนำเข้า ซึ่งต้องออนไลน์อยู่แล้ว ไม่ต้องโหลดลงทุกเครื่อง
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/__\//], // เส้นทางสงวนของ Firebase Hosting
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // แผนที่ OpenStreetMap: เก็บเฉพาะ tile ที่เคยเปิดดู (ไม่ดึงล่วงหน้า ตามนโยบายของ OSM)
            urlPattern: ({ url }) =>
              url.origin === "https://tile.openstreetmap.org",
            handler: "CacheFirst",
            options: {
              cacheName: "osm-tiles",
              expiration: {
                maxEntries: 1500,
                maxAgeSeconds: 7 * 24 * 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [200] }, // ต้องเป็นคำตอบ CORS (ตั้ง crossOrigin ที่ TileLayer) ไม่เอา opaque
            },
          },
        ],
      },
    }),
  ],
});
