import { Router, type IRouter } from "express";
import adminRouter from "./admin";
import authRouter from "./auth";
import fibraRouter from "./fibra";
import healthRouter from "./health";
import operationsRouter from "./operations";
import ordersRouter from "./orders";
import paymentsRouter from "./payments";
import ticketsRouter from "./tickets";
import walletRouter from "./wallet";
import workspaceRouter from "./workspace";

const router: IRouter = Router();
router.use(healthRouter);
router.use(authRouter);
router.use("/admin", adminRouter);
router.use(fibraRouter);
router.use(operationsRouter);
router.use(ordersRouter);
router.use(paymentsRouter);
router.use(ticketsRouter);
router.use(walletRouter);
router.use(workspaceRouter);

export default router;
