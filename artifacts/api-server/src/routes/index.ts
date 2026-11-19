import { Router, type IRouter } from "express";
import healthRouter from "./health";
import jusoorRouter from "./jusoor";

const router: IRouter = Router();

router.use(healthRouter);
router.use(jusoorRouter);

export default router;
