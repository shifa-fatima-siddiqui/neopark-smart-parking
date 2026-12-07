require("dotenv").config();

const http = require("http");
const express = require("express");
const cors = require("cors");
const Redis = require("ioredis");
const connectDB = require("./src/config/db");
const { initSocket, emitSlotUpdate } = require("./src/config/socket");

const PORT = process.env.PORT || 5004;
const EVENT_CHANNEL = "neopark:events";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000", credentials: true }));

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    service: "realtime-service",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});

const startServer = async () => {
  try {
    await connectDB();

    const httpServer = http.createServer(app);
    initSocket(httpServer);

    // Subscribe to Redis Pub/Sub events from Booking Service
    const subClient = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379");
    await subClient.subscribe(EVENT_CHANNEL);
    subClient.on("message", (channel, message) => {
      if (channel !== EVENT_CHANNEL) return;
      try {
        const parsed = JSON.parse(message);
        if (parsed.event === "slot:update" && parsed.data) {
          const { lotId, slotId, status, availableSlots } = parsed.data;
          emitSlotUpdate(lotId, slotId, status, availableSlots);
        }
      } catch (err) {
        console.warn(`[PubSub] Invalid event payload: ${err.message}`);
      }
    });

    // Register Bull worker
    require("./src/queues/workers/booking.worker");

    httpServer.listen(PORT, () => {
      console.log(`[Realtime Service] Running on port ${PORT}`);
      console.log(`[Realtime Service] Health: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("[Realtime Service] Failed to start:", error.message);
    process.exit(1);
  }
};

startServer();
