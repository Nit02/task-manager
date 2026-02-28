import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

const app = express();

/* ---- Core middlewares ---- */
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "*",
    credentials: true,
  })
);

app.use(
  express.json({
    limit: "16kb",
  })
);

app.use(
  express.urlencoded({
    limit: "16kb",
    extended: true,
  })
);

app.use(cookieParser());

/* ---- Static assets ---- */
app.use(express.static("public"));

// Import routes
import healthCheckRouter from "./routes/health-check.routes";
import authRouter from "./routes/auth.route";
import taskRouter from "./routes/task.route";

// Routes declaration
app.use("/health-check", healthCheckRouter);
app.use("/auth", authRouter);
app.use("/tasks", taskRouter);

export default app;