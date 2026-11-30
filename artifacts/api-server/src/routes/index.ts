import { Router, type IRouter } from "express";
import adminRouter from "./admin";
import authRouter from "./auth";
import fibraRouter from "./fibra";
import healthRouter from "./health";

const router: IRouter = Router();
router.use(healthRouter);
router.use(authRouter);
router.use("/admin", adminRouter);
router.use(fibraRouter);

export default router;
