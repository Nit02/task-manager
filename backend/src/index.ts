import dotenv from "dotenv";
import app from "./app";

/* ---- Load environment variables ---- */
dotenv.config({
  path: process.env.NODE_ENV === "production" ? "./.env" : "./.env-local",
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 8000;

/* ---- Start HTTP server ---- */
const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

/* ---- Graceful shutdown handling ---- */
const shutdown = (signal: string) => {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  server.close(() => {
    console.log("Server closed successfully.");
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));