/**
 * Real Redis Lua Lock Concurrency & Latency Benchmark (zero external deps via RESP/TCP).
 * Usage: REDIS_PORT=6399 node scripts/redis-lock-benchmark.js
 */
const net = require("node:net");

const HOST = process.env.REDIS_HOST || "127.0.0.1";
const PORT = Number(process.env.REDIS_PORT || 6399);

const RELEASE_LUA =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

const encodeCommand = (...args) => {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg);
    out += `$${Buffer.byteLength(str)}\r\n${str}\r\n`;
  }
  return out;
};

const sendCommand = (...args) =>
  new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: HOST, port: PORT }, () => {
      socket.write(encodeCommand(...args));
    });
    let buf = "";
    socket.on("data", (chunk) => {
      buf += chunk.toString();
      if (buf.endsWith("\r\n")) {
        socket.end();
        resolve(buf.trim());
      }
    });
    socket.on("error", reject);
  });

const percentile = (sorted, p) => sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];

const main = async () => {
  await sendCommand("FLUSHDB");

  // 1. Concurrent race: 50 simultaneous lock attempts on 1 slot
  const tRaceStart = performance.now();
  const raceResults = await Promise.all(
    Array.from({ length: 50 }, async (_, i) => {
      const t0 = performance.now();
      const res = await sendCommand("SET", "lock:slot:bench-race", `req-${i}`, "NX", "PX", "5000");
      return { res, ms: performance.now() - t0 };
    })
  );
  const raceTotalMs = performance.now() - tRaceStart;
  const winners = raceResults.filter((r) => r.res === "+OK").length;
  const rejected = raceResults.filter((r) => r.res === "$-1").length;
  const raceLatencies = raceResults.map((r) => r.ms).sort((a, b) => a - b);

  console.log(
    `Concurrent Race (50 requests -> 1 slot): ${winners} winner, ${rejected} rejected in ${raceTotalMs.toFixed(2)}ms | p50: ${percentile(raceLatencies, 50).toFixed(2)}ms | p95: ${percentile(raceLatencies, 95).toFixed(2)}ms`
  );

  // 2. Sequential lock + Lua release cycle (100 iterations)
  const cycleLatencies = [];
  for (let i = 0; i < 100; i++) {
    const token = `tok-${i}`;
    const t0 = performance.now();
    await sendCommand("SET", "lock:slot:bench-cycle", token, "NX", "PX", "5000");
    await sendCommand("EVAL", RELEASE_LUA, "1", "lock:slot:bench-cycle", token);
    cycleLatencies.push(performance.now() - t0);
  }
  cycleLatencies.sort((a, b) => a - b);
  const avg = cycleLatencies.reduce((a, b) => a + b, 0) / cycleLatencies.length;

  console.log(
    `Lock + Lua Release Cycle (100 runs): min: ${cycleLatencies[0].toFixed(2)}ms | avg: ${avg.toFixed(2)}ms | p95: ${percentile(cycleLatencies, 95).toFixed(2)}ms | max: ${cycleLatencies[cycleLatencies.length - 1].toFixed(2)}ms`
  );
};

main().catch((err) => {
  console.error("Redis benchmark failed:", err.message);
  process.exit(1);
});
