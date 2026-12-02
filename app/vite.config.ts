import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The app calls the backend at ./api (same origin). In `npm run dev` and `npm run preview`, Vite forwards
// /api to the FastAPI server (backend/main.py); set API_PROXY if it runs somewhere other than port 8000.
const proxy = { "/api": { target: process.env.API_PROXY ?? "http://127.0.0.1:8000", changeOrigin: true } };

// base "./" lets the same build run on Vercel, Netlify, GitHub Pages, or from the backend itself.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
});
