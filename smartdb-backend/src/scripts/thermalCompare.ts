// Paints ONE thermal frame in every palette, smooth and blocky, into the folder thermal-tests/.
// Upload these pictures to your Roboflow model's test page to find which style it detects.
// Run:  npm run thermal-compare            (uses the newest frame saved in Firestore)
//       npm run thermal-compare -- --demo  (uses a made-up frame with one hot spot, needs no hardware)
import { mkdirSync, writeFileSync } from "fs";
import type { Grid } from "../models/schemas";
import { analyzeGrid, PALETTE_NAMES, renderPng } from "../services/thermalService";

function demoGrid(): Grid {
  const pixels: number[] = [];
  for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) {
    const hot = 48 * Math.exp(-((x - 20) ** 2 + (y - 10) ** 2) / 14);
    pixels.push(+(27 + Math.sin(x / 5) * 0.8 + Math.cos(y / 4) * 0.6 + hot).toFixed(1));
  }
  return { width: 32, height: 24, pixels };
}

async function main() {
  let grid: Grid;
  if (process.argv.includes("--demo")) {
    grid = demoGrid();
  } else {
    const { getDemoDevice } = await import("../models/deviceModel");
    const { getLatestThermal } = await import("../models/readingModel");
    const frame = await getLatestThermal(await getDemoDevice());
    if (!frame) { console.log("No saved thermal frame yet. Send one first, or use:  npm run thermal-compare -- --demo"); process.exit(1); }
    grid = frame;
  }
  const stats = analyzeGrid(grid);
  mkdirSync("thermal-tests", { recursive: true });
  for (const palette of PALETTE_NAMES) {
    for (const smooth of [true, false]) {
      const file = `thermal-tests/${palette}-${smooth ? "smooth" : "blocky"}.png`;
      writeFileSync(file, renderPng(grid, stats, { palette, smooth, upscale: 16 }));
      console.log("saved", file);
    }
  }
  console.log(`\nFrame: min ${stats.minC} °C, max ${stats.maxC} °C. Upload these to your Roboflow model's test page and note which one it detects.`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
