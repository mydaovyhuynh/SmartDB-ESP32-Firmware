import { app } from "./app";
import { config } from "./config/env";
import { flushDevice, getDemoDevice } from "./models/deviceModel";
import { flushHourly } from "./models/readingModel";
import { startMonitor } from "./services/monitorService";

// server.ts STARTS everything: opens the port and begins the background offline check.
app.listen(config.port, () => {
  console.log(`SmartDB backend listening on :${config.port}`);
  startMonitor();
});

// When you stop the server (Ctrl+C), save what is still waiting in memory so nothing is lost.
async function shutdown() {
  try {
    await flushDevice(true);
    await flushHourly(await getDemoDevice());
  } finally {
    process.exit(0);
  }
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
