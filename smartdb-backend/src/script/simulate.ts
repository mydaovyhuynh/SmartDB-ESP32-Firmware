// SIMULATED sensor data, for testing the backend without hardware. Never present this as real readings.
// usage: npm run simulate -- <baseUrl> <deviceKey> [normal|hot|spike]
const [baseUrl = "http://localhost:3000", key = "", mode = "normal"] = process.argv.slice(2);
if (!key) {
  console.error("usage: npm run simulate -- <baseUrl> <deviceKey> [normal|hot|spike]");
  process.exit(1);
}

const W = 32, H = 24;
function fakeGrid(hot: boolean): number[] {
  const pixels: number[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d2 = (x - 20) ** 2 + (y - 10) ** 2;
    const blob = hot ? 50 * Math.exp(-d2 / 18) : 0; // a hot spot around (20,10)
    pixels.push(+(28 + Math.random() * 0.6 + blob).toFixed(1));
  }
  return pixels;
}

let tick = 0;
async function send() {
  const body: Record<string, unknown> = {
    current: +(mode === "spike" ? 22 + Math.random() : 8 + Math.random()).toFixed(2),
  };
  if (tick % 2 === 0) body.thermal = { width: W, height: H, pixels: fakeGrid(mode === "hot") }; // thermal every 2nd request
  tick++;
  try {
    const res = await fetch(`${baseUrl}/api/ingest`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-key": key },
      body: JSON.stringify(body),
    });
    console.log(`[SIMULATED ${mode}] ${res.status}`, await res.text());
  } catch (e) {
    console.error("request failed:", e instanceof Error ? e.message : e);
  }
}
void send();
setInterval(send, 5000);