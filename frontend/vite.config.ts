import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type ProxyOptions } from "vite";

const BACKEND_TARGET = "http://127.0.0.1:8000";

const backendProxy: Record<string, string | ProxyOptions> = {
  "/api": {
    target: BACKEND_TARGET,
    changeOrigin: true,
    configure: (proxy) => {
      proxy.on("error", (_err, _req, res) => {
        if ("writeHead" in res && !res.headersSent) {
          res.writeHead(503, { "Content-Type": "application/json" });
        }
        res.end(
          JSON.stringify({
            detail: `Unable to reach the EduMate AI backend at ${BACKEND_TARGET}. Confirm the FastAPI server is running on port 8000.`,
          })
        );
      });
    },
  },
  "/health": {
    target: BACKEND_TARGET,
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    proxy: backendProxy,
  },
  preview: {
    host: true,
    port: 4173,
    proxy: backendProxy,
  },
});
