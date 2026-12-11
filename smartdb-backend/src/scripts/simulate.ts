
// SIMULATED sensor data for testing the backend without hardware.
// Usage: npm run simulate -- http://localhost:3000 YOUR_DEVICE_KEY hot
// Modes: normal | hot | spike

const [baseUrl = "http://localhost:3000", key = "", mode = "normal"] =
  process.argv.slice(2);

if (!key) {
  console.error("Please provide your device API key.");
  process.exit(1);
}

if (!["normal", "hot", "spike"].includes(mode)) {
  console.error("Mode must be normal, hot, or spike.");
  process.exit(1);
}

const W = 32;
const H = 24;

// Hotspot simulation state
let tick = 0;
let hotspotTemp = 30;
let hotspotSize = 18;
let hotspotX = 20;
let hotspotY = 10;

function updateHotspot() {
  // Gradually heat up, then cool down.
  const cycle = tick % 60;

  if (cycle < 40) {
    hotspotTemp += 0.7;
  } else {
    hotspotTemp -= 1.0;
  }

  // Keep temperature within a realistic demo range.
  hotspotTemp = Math.max(30, Math.min(85, hotspotTemp));

  // Slightly change the hotspot's position and size.
  hotspotX = 20 + Math.sin(tick / 8) * 2;
  hotspotY = 10 + Math.cos(tick / 10) * 1.5;
  hotspotSize = 18 + Math.sin(tick / 6) * 5;
}

function fakeGrid(): number[] {
  const pixels: number[] = [];

  updateHotspot();

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const distance =
        (x - hotspotX) ** 2 + (y - hotspotY) ** 2;

      // Temperature gradually decreases away from the hotspot.
      const blob =
        mode === "hot"
          ? (hotspotTemp - 28) * Math.exp(-distance / hotspotSize)
          : 0;

      // Small background temperature variations.
      const background =
        28 +
        Math.sin(x / 5) * 0.5 +
        Math.cos(y / 4) * 0.5 +
        Math.random() * 0.4;

      pixels.push(+(background + blob).toFixed(1));
    }
  }

  return pixels;
}

async function send() {
  const body: Record<string, unknown> = {
    current: +(
      mode === "spike"
        ? 22 + Math.random()
        : 8 + Math.random()
    ).toFixed(2),
  };

  // Send thermal data every second request.
  if (tick % 2 === 0) {
    body.thermal = {
      width: W,
      height: H,
      pixels: fakeGrid(),
    };
  }

  tick++;

  try {
    const res = await fetch(`${baseUrl}/api/ingest`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-key": key,
      },
      body: JSON.stringify(body),
    });

    console.log(
      `[SIMULATED ${mode}] ${res.status}`,
      await res.text()
    );

    if (mode === "hot") {
      console.log(
        `Hotspot temperature: ${hotspotTemp.toFixed(1)} °C`
      );
    }
  } catch (error) {
    console.error(
      "Request failed:",
      error instanceof Error ? error.message : error
    );
  }
}

// Send immediately, then every 5 seconds.
void send();
setInterval(send, 5000);
