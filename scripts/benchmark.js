/**
 * Full-Stack HTTP Benchmark Script (run against live API Gateway at http://localhost:5000/api).
 * Measures p50 and p95 for GET /api/health, GET /api/parking, and POST /api/bookings.
 * Usage: node scripts/benchmark.js
 */
const API_URL = process.env.API_URL || "http://localhost:5000/api";

const percentile = (sorted, p) => {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
};

const summarize = (label, latencies, ok, total) => {
  latencies.sort((a, b) => a - b);
  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  console.log(
    `${label} (${ok}/${total} OK) -> min: ${latencies[0].toFixed(2)}ms | p50: ${percentile(latencies, 50).toFixed(2)}ms | p95: ${percentile(latencies, 95).toFixed(2)}ms | avg: ${avg.toFixed(2)}ms | max: ${latencies[latencies.length - 1].toFixed(2)}ms`
  );
};

const measureGet = async (label, url, count = 50) => {
  const latencies = [];
  let ok = 0;

  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    const res = await fetch(url);
    latencies.push(performance.now() - t0);
    if (res.ok) ok++;
  }

  summarize(label, latencies, ok, count);
};

const ensureDemoAuth = async () => {
  const creds = { email: "driver@neopark.demo", password: "Password123!" };
  let res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(creds),
  });
  if (!res.ok) {
    res = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Demo Driver", ...creds, vehicleNumber: "KA01NP2026" }),
    });
  }
  const body = await res.json();
  return body?.data?.token || null;
};

const measureBookings = async (token, count = 20) => {
  const lotsRes = await fetch(`${API_URL}/parking`);
  const lotsJson = await lotsRes.json();
  const lots = lotsJson?.data?.lots || lotsJson?.data || [];
  if (!lots.length) {
    console.log("POST /api/bookings skipped (no parking lots seeded yet).");
    return;
  }

  const slotsRes = await fetch(`${API_URL}/parking/${lots[0]._id}/slots`);
  const slotsJson = await slotsRes.json();
  const slots = slotsJson?.data?.slots || slotsJson?.data || [];
  if (!slots.length) {
    console.log("POST /api/bookings skipped (no slots seeded in first lot).");
    return;
  }

  const slotId = slots[0]._id;
  const latencies = [];
  let okOrConflict = 0;

  for (let i = 0; i < count; i++) {
    const start = new Date(Date.now() + (i + 2) * 3600_000).toISOString();
    const end = new Date(Date.now() + (i + 3) * 3600_000).toISOString();
    const t0 = performance.now();
    const res = await fetch(`${API_URL}/bookings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "Idempotency-Key": `bench-${Date.now()}-${i}`,
      },
      body: JSON.stringify({ slotId, startTime: start, endTime: end, vehicleNumber: "KA01NP2026" }),
    });
    latencies.push(performance.now() - t0);
    if (res.status === 201 || res.status === 200 || res.status === 409) okOrConflict++;
  }

  summarize("POST /api/bookings", latencies, okOrConflict, count);
};

const main = async () => {
  console.log(`Running NeoPark HTTP benchmark against ${API_URL}...`);
  await measureGet("GET /api/health", `${API_URL}/health`, 50);
  await measureGet("GET /api/parking", `${API_URL}/parking`, 50);

  const token = await ensureDemoAuth();
  if (token) {
    await measureBookings(token, 20);
  }
};

main().catch((err) => {
  console.error("Benchmark failed (is Docker Compose running?):", err.message);
  process.exit(1);
});
