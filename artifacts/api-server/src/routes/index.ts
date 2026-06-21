import { Router, type IRouter } from "express";
import healthRouter from "./health";
import calculatorRouter from "./calculator";

const router: IRouter = Router();

router.use(healthRouter);
router.use(calculatorRouter);

export default router;
