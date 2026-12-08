/**
 * HTTP & Concurrent Booking Benchmark Script (run against live API Gateway).
 * Usage: node scripts/benchmark.js
 */
const API_URL = process.env.API_URL || "http://localhost:5000/api";

const percentile = (sorted, p) => {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
};

const measureEndpoint = async (label, url, count = 50) => {
  const latencies = [];
  let ok = 0;

  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    const res = await fetch(url);
    latencies.push(performance.now() - t0);
    if (res.ok) ok++;
  }

  latencies.sort((a, b) => a - b);
  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  console.log(
    `${label} (${ok}/${count} OK) -> min: ${latencies[0].toFixed(2)}ms | avg: ${avg.toFixed(2)}ms | p95: ${percentile(latencies, 95).toFixed(2)}ms | max: ${latencies[latencies.length - 1].toFixed(2)}ms`
  );
};

const main = async () => {
  console.log(`Running NeoPark HTTP benchmark against ${API_URL}...`);
  await measureEndpoint("GET /api/health", `${API_URL}/health`, 50);
  await measureEndpoint("GET /api/parking", `${API_URL}/parking`, 50);
};

main().catch((err) => {
  console.error("Benchmark failed (is Docker Compose running?):", err.message);
  process.exit(1);
});
