import { Router, type IRouter } from "express";
import fibraRouter from "./fibra";
import healthRouter from "./health";

const router: IRouter = Router();

router.use(healthRouter);
router.use(fibraRouter);

export default router;
