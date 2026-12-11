
import { mkdirSync, writeFileSync } from "fs";
import { PNG } from "pngjs";

// SmartDB synthetic thermal dataset generator.
// Output: thermal-dataset-v2/
// Run: npm run thermal-dataset -- --n 30 --seed 7

const W = 32;
const H = 24;
const SCALE = 10;

const OUT_W = W * SCALE;
const OUT_H = H * SCALE;

const OUT = "thermal-dataset-v2";

const MIN_TEMP = 25;
const MAX_TEMP = 80;

const CLASS_ID = {
  warning: 0,
  hot: 1,
} as const;

type Category = "normal" | "warning" | "hot";
type Shape = "connection" | "cable" | "breaker";

interface Hotspot {
  category: "warning" | "hot";
  shape: Shape;
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  angle: number;
  peak: number;
}

interface Frame {
  category: Category;
  pixels: number[];
  hotspots: Hotspot[];
}

// --------------------------------------------------
// 1. Arguments and seeded random generator
// --------------------------------------------------

function arg(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? Number(process.argv[index + 1]) : fallback;
}

const COUNT = arg("n", 30);
const SEED = arg("seed", 7);

if (!Number.isInteger(COUNT) || COUNT < 3) {
  throw new Error("--n must be an integer of at least 3");
}

if (!Number.isInteger(SEED)) {
  throw new Error("--seed must be an integer");
}

function mulberry32(seed: number) {
  let a = seed;

  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;

    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rnd = mulberry32(SEED);

const between = (min: number, max: number) =>
  min + (max - min) * rnd();

const pick = <T>(items: T[]): T =>
  items[Math.floor(rnd() * items.length)];

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const gauss = () => {
  const u1 = Math.max(rnd(), 0.000001);
  const u2 = rnd();

  return Math.sqrt(-2 * Math.log(u1)) *
    Math.cos(2 * Math.PI * u2);
};

// --------------------------------------------------
// 2. Create hotspot geometry
// --------------------------------------------------


function createHotspot(
  category: "warning" | "hot"
): Hotspot {
  const shape = pick<Shape>([
    "connection",
    "cable",
    "breaker",
  ]);

  let sx: number;
  let sy: number;

  if (shape === "connection") {
    sx = between(1.0, 2.0);
    sy = between(0.8, 1.7);
  } else if (shape === "cable") {
    sx = between(2.5, 4.5);
    sy = between(0.65, 1.15);
  } else {
    // Wider, softer breaker heating.
    sx = between(2.4, 3.2);
    sy = between(2.4, 3.2);
  }

  const peak = category === "warning"
    ? between(50, 60)
    : between(62, 80);

  return {
    category,
    shape,
    cx: between(4, W - 5),
    cy: between(4, H - 5),
    sx,
    sy,
    angle: shape === "breaker"
      ? between(-0.12, 0.12)
      : between(-0.45, 0.45),
    peak,
  };
}


// --------------------------------------------------
// 3. Hotspot temperature influence
// --------------------------------------------------


function hotspotInfluence(
  x: number,
  y: number,
  source: Hotspot
): number {
  const dx = x - source.cx;
  const dy = y - source.cy;

  const cos = Math.cos(source.angle);
  const sin = Math.sin(source.angle);

  const rx = dx * cos + dy * sin;
  const ry = -dx * sin + dy * cos;

  // Gaussian temperature falloff.
  // This creates smooth, rounded thermal edges.
  const distance =
    (rx * rx) / (2 * source.sx * source.sx) +
    (ry * ry) / (2 * source.sy * source.sy);

  return Math.exp(-distance);
}


// --------------------------------------------------
// 4. Generate thermal background and hotspots
// --------------------------------------------------


function makeFrame(category: Category): Frame {
  // Cooler enclosure wall temperature.
  const ambient = between(28, 33);

  const slopeX = between(-1.5, 1.5);
  const slopeY = between(-1.0, 1.0);

  const noise = between(0.25, 0.55);

  const hotspots: Hotspot[] = [];

  if (category === "warning") {
    const count = rnd() < 0.25 ? 2 : 1;

    for (let i = 0; i < count; i++) {
      hotspots.push(createHotspot("warning"));
    }
  }

  if (category === "hot") {
    const count = rnd() < 0.30 ? 2 : 1;

    for (let i = 0; i < count; i++) {
      hotspots.push(createHotspot("hot"));
    }

    if (rnd() < 0.25) {
      hotspots.push(createHotspot("warning"));
    }
  }

  // Simulated normal breaker rows.
  const breakerRows = [
    {
      centerY: between(5, 7),
      width: between(0.8, 1.3),
      heat: between(4, 7),
    },
    {
      centerY: between(11, 13),
      width: between(0.8, 1.3),
      heat: between(5, 9),
    },
    {
      centerY: between(17, 19),
      width: between(0.8, 1.3),
      heat: between(4, 7),
    },
  ];

  const backgroundTexture = Array.from(
    { length: W * H },
    () => noise * gauss()
  );

  const pixels: number[] = [];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = x / (W - 1);
      const ny = y / (H - 1);

      let temperature =
        ambient +
        slopeX * (nx - 0.5) +
        slopeY * (ny - 0.5);

      // Slight background variation.
      temperature +=
        0.35 * Math.sin(nx * Math.PI * 2) +
        0.3 * Math.cos(ny * Math.PI * 2);

      // Add naturally warmer horizontal breaker rows.
      for (const row of breakerRows) {
        const distance = y - row.centerY;

        const rowInfluence = Math.exp(
          -(distance * distance) /
          (2 * row.width * row.width)
        );

        // Slight temperature variation along each row.
        const rowVariation =
          0.85 + 0.15 * Math.sin(nx * Math.PI * 2);

        temperature +=
          row.heat * rowInfluence * rowVariation;
      }

      // Subtle thermal sensor noise.
      temperature += backgroundTexture[y * W + x];
      temperature += between(-0.12, 0.12);

      // Apply localized abnormal hotspots.
      for (const source of hotspots) {
        const influence = hotspotInfluence(x, y, source);

        const hotspotTemp =
          ambient + (source.peak - ambient) * influence;

        temperature = Math.max(temperature, hotspotTemp);
      }

      pixels.push(
        +clamp(temperature, MIN_TEMP, MAX_TEMP).toFixed(2)
      );
    }
  }

  return {
    category,
    pixels,
    hotspots,
  };
}

// --------------------------------------------------
// 5. Fixed thermal color scale
// --------------------------------------------------

interface ColorStop {
  temperature: number;
  color: [number, number, number];
}

// The temperature scale never changes between images.
const COLOR_STOPS: ColorStop[] = [
  { temperature: 25, color: [5, 12, 55] },
  { temperature: 34, color: [15, 55, 145] },
  { temperature: 42, color: [20, 145, 190] },
  { temperature: 48, color: [25, 180, 105] },
  { temperature: 53, color: [220, 215, 35] },
  { temperature: 59, color: [245, 135, 20] },
  { temperature: 68, color: [220, 45, 15] },
  { temperature: 80, color: [90, 0, 0] },
];

function temperatureToColor(
  temperature: number
): [number, number, number] {
  const temp = clamp(temperature, MIN_TEMP, MAX_TEMP);

  for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
    const a = COLOR_STOPS[i];
    const b = COLOR_STOPS[i + 1];

    if (temp >= a.temperature && temp <= b.temperature) {
      const ratio =
        (temp - a.temperature) /
        (b.temperature - a.temperature);

      return [
        Math.round(a.color[0] + (b.color[0] - a.color[0]) * ratio),
        Math.round(a.color[1] + (b.color[1] - a.color[1]) * ratio),
        Math.round(a.color[2] + (b.color[2] - a.color[2]) * ratio),
      ];
    }
  }

  return COLOR_STOPS[COLOR_STOPS.length - 1].color;
}

// --------------------------------------------------
// 6. Smooth image resizing
// --------------------------------------------------

function getInterpolatedTemperature(
  pixels: number[],
  x: number,
  y: number
): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);

  const x1 = Math.min(x0 + 1, W - 1);
  const y1 = Math.min(y0 + 1, H - 1);

  const fx = x - x0;
  const fy = y - y0;

  const a = pixels[y0 * W + x0];
  const b = pixels[y0 * W + x1];
  const c = pixels[y1 * W + x0];
  const d = pixels[y1 * W + x1];

  const top = a * (1 - fx) + b * fx;
  const bottom = c * (1 - fx) + d * fx;

  return top * (1 - fy) + bottom * fy;
}

// --------------------------------------------------
// 7. Render PNG
// --------------------------------------------------

function renderPng(pixels: number[]): Buffer {
  const png = new PNG({
    width: OUT_W,
    height: OUT_H,
  });

  for (let y = 0; y < OUT_H; y++) {
    for (let x = 0; x < OUT_W; x++) {
      const sourceX = x / SCALE;
      const sourceY = y / SCALE;

      const temperature = getInterpolatedTemperature(
        pixels,
        sourceX,
        sourceY
      );

      const [r, g, b] = temperatureToColor(temperature);

      const index = (y * OUT_W + x) * 4;

      png.data[index] = r;
      png.data[index + 1] = g;
      png.data[index + 2] = b;
      png.data[index + 3] = 255;
    }
  }

  return PNG.sync.write(png);
}

// --------------------------------------------------
// 8. Generate YOLO bounding boxes
// --------------------------------------------------


function yoloLine(source: Hotspot): string {
  // Estimate the visible hotspot boundary.
  // Smaller extents prevent excessive blue background
  // from being included in the annotation.

  const margin = 0.2;

  let extentX: number;
  let extentY: number;

  if (source.shape === "breaker") {
    // Rectangular hotspot.
    extentX = 1.35;
    extentY = 1.35;
  } else if (source.shape === "cable") {
    // Elongated hotspot.
    extentX = 1.5;
    extentY = 1.5;
  } else {
    // Small connection hotspot.
    extentX = 1.6;
    extentY = 1.6;
  }

  // Account for hotspot rotation.
  const cos = Math.abs(Math.cos(source.angle));
  const sin = Math.abs(Math.sin(source.angle));

  const halfWidth =
    extentX * (source.sx * cos + source.sy * sin) + margin;

  const halfHeight =
    extentY * (source.sx * sin + source.sy * cos) + margin;

  // Convert bounding box boundaries into image coordinates.
  const left = clamp(source.cx - halfWidth, 0, W);
  const right = clamp(source.cx + halfWidth, 0, W);

  const top = clamp(source.cy - halfHeight, 0, H);
  const bottom = clamp(source.cy + halfHeight, 0, H);

  const centerX = (left + right) / 2 / W;
  const centerY = (top + bottom) / 2 / H;

  const boxWidth = (right - left) / W;
  const boxHeight = (bottom - top) / H;

  const classId = CLASS_ID[source.category];

  return [
    classId,
    centerX.toFixed(6),
    centerY.toFixed(6),
    boxWidth.toFixed(6),
    boxHeight.toFixed(6),
  ].join(" ");
}


// --------------------------------------------------
// 9. Create balanced dataset
// --------------------------------------------------

const normalCount = Math.round(COUNT * 0.4);
const warningCount = Math.round(COUNT * 0.3);
const hotCount = COUNT - normalCount - warningCount;

const categories: Category[] = [
  ...Array(normalCount).fill("normal"),
  ...Array(warningCount).fill("warning"),
  ...Array(hotCount).fill("hot"),
];

// Shuffle so the categories are not always in the same order.
for (let i = categories.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [categories[i], categories[j]] = [
    categories[j],
    categories[i],
  ];
}

mkdirSync(OUT, { recursive: true });

let warningLabels = 0;
let hotLabels = 0;

console.log("\nGenerating improved thermal dataset...\n");

for (let i = 0; i < COUNT; i++) {
  const category = categories[i];
  const frame = makeFrame(category);

  const name = `frame_${String(i + 1).padStart(4, "0")}`;

  const labelLines = frame.hotspots.map(yoloLine);

  warningLabels += frame.hotspots.filter(
    (s) => s.category === "warning"
  ).length;

  hotLabels += frame.hotspots.filter(
    (s) => s.category === "hot"
  ).length;

  const pngBuffer = renderPng(frame.pixels);

  writeFileSync(`${OUT}/${name}.png`, pngBuffer);

  writeFileSync(
    `${OUT}/${name}.txt`,
    labelLines.join("\n") + (labelLines.length ? "\n" : "")
  );

  console.log(
    `${name}: ${category}, ${frame.hotspots.length} detection(s)`
  );
}

// --------------------------------------------------
// 10. Roboflow YOLO configuration
// --------------------------------------------------

const yaml = `train: ./
val: ./

nc: 2
names:
  0: warning
  1: hot
`;

writeFileSync(`${OUT}/data.yaml`, yaml);

console.log("\nDataset generation complete.");
console.log(`Images: ${COUNT}`);
console.log(`Normal: ${normalCount}`);
console.log(`Warning: ${warningCount}`);
console.log(`Hot: ${hotCount}`);
console.log(`Warning labels: ${warningLabels}`);
console.log(`Hot labels: ${hotLabels}`);
console.log(`Image size: ${OUT_W} x ${OUT_H}`);
console.log(`Temperature scale: ${MIN_TEMP}°C to ${MAX_TEMP}°C`);
console.log("Palette: fixed dark-blue to dark-red");
console.log(`Output folder: ${OUT}`);
console.log("\nNormal images have empty YOLO annotation files.");
