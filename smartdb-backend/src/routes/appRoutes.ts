import { Router } from "express";
import { listAlerts, reviewAlert } from "../controllers/alertController";
import { getHistory, getHome, getThermalLatest } from "../controllers/dashboardController";
import { appAuth } from "../middlewares/auth";
import { appLimiter } from "../middlewares/rateLimiters";

export const appRoutes = Router();

appRoutes.use(appLimiter, appAuth); // every route below needs the app key

appRoutes.get("/home", getHome);
appRoutes.get("/alerts", listAlerts);
appRoutes.post("/alerts/:id/review", reviewAlert);
appRoutes.get("/thermal/latest", getThermalLatest);
appRoutes.get("/history", getHistory);
