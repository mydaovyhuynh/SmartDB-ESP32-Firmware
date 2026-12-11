import express from "express";
import helmet from "helmet";
import { errorHandler, notFound } from "./middlewares/errorHandler";
import { requestLogger } from "./middlewares/requestLogger";
import { apiRouter } from "./routes";

// app.ts BUILDS the Express app but does not start it (that's server.ts), which keeps it easy to test.
export const app = express();

app.set("trust proxy", 1); // behind Render/Railway/Cloud Run
app.use(helmet());
app.use(requestLogger);
app.use(express.json({ limit: "32kb" })); // a 768-pixel thermal frame is about 5 KB of JSON

app.get("/health", (_req, res) => void res.json({ ok: true }));
app.use("/api", apiRouter);

app.use(notFound);      // no route matched
app.use(errorHandler);  // something threw
