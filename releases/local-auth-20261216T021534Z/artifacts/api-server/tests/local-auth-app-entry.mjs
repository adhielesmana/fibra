import express from "express";
import cookieParser from "cookie-parser";
import authRouter from "../src/routes/auth.ts";
import { sessionMiddleware } from "../src/lib/auth.ts";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use(sessionMiddleware);
app.use("/api", authRouter);

export default app;
