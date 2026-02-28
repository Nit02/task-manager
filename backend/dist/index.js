"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const app_1 = __importDefault(require("./app"));
/* ---- Load environment variables ---- */
dotenv_1.default.config({
    path: process.env.NODE_ENV === "production" ? "./.env" : "./.env-local",
});
const PORT = process.env.PORT ? Number(process.env.PORT) : 8000;
/* ---- Start HTTP server ---- */
const server = app_1.default.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
/* ---- Graceful shutdown handling ---- */
const shutdown = (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(() => {
        console.log("Server closed successfully.");
        process.exit(0);
    });
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
