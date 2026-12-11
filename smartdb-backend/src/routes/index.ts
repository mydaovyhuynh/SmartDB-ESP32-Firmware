import { Router } from "express";
import { appRoutes } from "./appRoutes";
import { deviceRoutes } from "./deviceRoutes";

export const apiRouter = Router();

apiRouter.use(deviceRoutes); // /api/ingest (device key)
apiRouter.use(appRoutes);    // everything else under /api (app login)
