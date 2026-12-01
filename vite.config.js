import { defineConfig, loadEnv } from "vite";
import { createAiMiddleware } from "./server/ai.js";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const configure = (server) => {
    server.middlewares.use(
      createAiMiddleware({
        apiKey: process.env.OPENAI_API_KEY || env.OPENAI_API_KEY,
        model: process.env.OPENAI_MODEL || env.OPENAI_MODEL || "gpt-6.1-terra",
      }),
    );
  };
  return {
    base: "./",
    plugins: [
      {
        name: "lectureflow-api",
        configureServer: configure,
        configurePreviewServer: configure,
      },
    ],
  };
});
