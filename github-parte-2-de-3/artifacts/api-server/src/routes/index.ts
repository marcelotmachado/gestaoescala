import { Router, type IRouter } from "express";
import healthRouter from "./health";
import { authenticated } from "../middlewares/auth";
import people from "./people";
import config from "./config";
import schedules from "./schedules";
import operations from "./operations";
import documents from "./documents";
import notifications from "./notifications";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authenticated);
router.use(people,config,schedules,operations,documents,notifications);

export default router;
