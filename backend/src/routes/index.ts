import {Router} from "express";
import {deviceRoutes} from "./deviceRoutes";

export const apiRouter = Router();
apiRouter.use(deviceRoutes);