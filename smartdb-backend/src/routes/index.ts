import {Router} from "express";
import {deviceRoutes} from "./deviceRoutes";
import {appRoutes} from "./appRoutes";

export const apiRouter = Router();
apiRouter.use(deviceRoutes);
apiRouter.use(appRoutes);