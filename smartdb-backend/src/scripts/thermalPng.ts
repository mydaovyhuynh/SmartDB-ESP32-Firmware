
// Automatically saves the newest thermal frame from Firestore every 5 seconds.
// Run: npm run thermal-png
// Stop: Ctrl + C

import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { getDemoDevice } from "../models/deviceModel";
import { getLatestThermal } from "../models/readingModel";
import { analyzeGrid, renderPng } from "../services/thermalService";

const CAPTURE_INTERVAL_MS = 5000;
const OUTPUT_FOLDER = "thermal-hot";

let isSaving = false;

async function saveLatestFrame(device: Awaited<ReturnType<typeof getDemoDevice>>) {
  // Prevent another capture from starting before the previous one finishes.
  if (isSaving) return;

  isSaving = true;

  try {
    const frame = await getLatestThermal(device);

    if (!frame) {
      console.log("No thermal frame found yet. Waiting for sensor data...");
      return;
    }

    const stats = analyzeGrid(frame);

    // Create the folder if it doesn't exist.
    mkdirSync(OUTPUT_FOLDER, { recursive: true });

    // Generate a unique filename using the current timestamp.
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `thermal-${timestamp}.png`;
    const filePath = join(OUTPUT_FOLDER, filename);

    writeFileSync(filePath, renderPng(frame, stats));

    const age = Math.round(
      (Date.now() - frame.updatedAt.getTime()) / 1000
    );

    console.log(`\nSaved: ${filePath}`);
    console.log(`Frame: ${frame.width}x${frame.height}`);
    console.log(`Age: ${age} seconds`);
    console.log(
      `Min: ${stats.minC} °C | Max: ${stats.maxC} °C | Average: ${stats.avgC} °C`
    );
    console.log(
      `Hottest pixel: column ${stats.hotspot.x}, row ${stats.hotspot.y}`
    );
  } catch (error) {
    console.error("Error saving thermal frame:", error);
  } finally {
    isSaving = false;
  }
}

async function main() {
  const device = await getDemoDevice();

  console.log("Starting automatic thermal capture...");
  console.log(`Saving images every ${CAPTURE_INTERVAL_MS / 1000} seconds.`);
  console.log(`Output folder: ${OUTPUT_FOLDER}`);
  console.log("Press Ctrl + C to stop.\n");

  // Capture immediately when the script starts.
  await saveLatestFrame(device);

  // Continue capturing every 5 seconds.
  setInterval(() => {
    void saveLatestFrame(device);
  }, CAPTURE_INTERVAL_MS);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
