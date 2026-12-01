// Configuración de Vite: integra React/Tailwind 4, alias de código y proxy de API en desarrollo.
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { cwd } from "node:process";

// Mantiene /api en la URL pública y lo reenvía al backend configurado para evitar CORS en desarrollo.
export default defineConfig(({ mode }) => {
  const viteEnv = loadEnv(mode, cwd(), "");
  const backendUrl = viteEnv.VITE_BACKEND_URL;

  if (!viteEnv.VITE_BACKEND_URL) {
    console.warn("Falta VITE_BACKEND_URL");
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "./src") },
    },
    server: {
      proxy: {
        "/api": {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
  };
});
