const Bull = require("bull");

const JOB_TYPES = {
  BOOKING_CONFIRMATION: "BOOKING_CONFIRMATION",
  AUTO_CANCEL: "AUTO_CANCEL",
  AUTO_COMPLETE: "AUTO_COMPLETE",
};

const redisConfig = {
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: Number(process.env.REDIS_PORT) || 6379,
  db: 1,
};

if (process.env.REDIS_PASSWORD) {
  redisConfig.password = process.env.REDIS_PASSWORD;
}

const bookingQueue = new Bull("bookingQueue", {
  redis: redisConfig,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 2000,
    },
    removeOnComplete: 50,
    removeOnFail: 100,
  },
});

bookingQueue.on("completed", (job) => {
  console.log(`[Queue] Job completed — type: ${job.data?.type}, id: ${job.id}`);
});

bookingQueue.on("failed", (job, err) => {
  console.error(
    `[Queue] Job failed — type: ${job.data?.type}, id: ${job.id}, error: ${err.message}`
  );
});

bookingQueue.on("stalled", (job) => {
  console.warn(`[Queue] Job stalled (will retry) — id: ${job.id}`);
});

module.exports = { bookingQueue, JOB_TYPES };
