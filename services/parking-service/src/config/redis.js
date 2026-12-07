const Redis = require("ioredis");

const redisClient = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
  lazyConnect: true,
});

redisClient.on("connect", () => {
  console.log("[Parking Service] Redis connected");
});

redisClient.on("error", (err) => {
  console.error(`[Parking Service] Redis error: ${err.message}`);
});

module.exports = redisClient;
