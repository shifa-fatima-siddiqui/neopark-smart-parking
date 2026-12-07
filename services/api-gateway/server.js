require("dotenv").config();

const http = require("http");
const express = require("express");
const cors = require("cors");
const { createProxyMiddleware } = require("http-proxy-middleware");

const PORT = process.env.PORT || 5000;
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:5001";
const PARKING_SERVICE_URL = process.env.PARKING_SERVICE_URL || "http://localhost:5002";
const BOOKING_SERVICE_URL = process.env.BOOKING_SERVICE_URL || "http://localhost:5003";
const REALTIME_SERVICE_URL = process.env.REALTIME_SERVICE_URL || "http://localhost:5004";

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    service: "api-gateway",
    message: "NeoPark API Gateway is running",
    timestamp: new Date().toISOString(),
    routes: {
      auth: AUTH_SERVICE_URL,
      parking: PARKING_SERVICE_URL,
      booking: BOOKING_SERVICE_URL,
      realtime: REALTIME_SERVICE_URL,
    },
  });
});

const proxyErrorHandler = (serviceName) => (err, req, res) => {
  console.error(`[Gateway] ${serviceName} proxy error:`, err.message);
  if (res && typeof res.status === "function" && !res.headersSent) {
    res.status(502).json({
      success: false,
      message: `${serviceName} is currently unavailable.`,
    });
  } else if (res && typeof res.end === "function" && !res.writableEnded) {
    res.end();
  }
};

// Note: Do NOT register express.json() before proxy middlewares so request body streams stay intact.
app.use(
  "/api/auth",
  createProxyMiddleware({
    target: AUTH_SERVICE_URL,
    changeOrigin: true,
    onError: proxyErrorHandler("auth-service"),
  })
);

app.use(
  "/api/parking",
  createProxyMiddleware({
    target: PARKING_SERVICE_URL,
    changeOrigin: true,
    onError: proxyErrorHandler("parking-service"),
  })
);

app.use(
  "/api/slots",
  createProxyMiddleware({
    target: PARKING_SERVICE_URL,
    changeOrigin: true,
    onError: proxyErrorHandler("parking-service"),
  })
);

app.use(
  "/api/bookings",
  createProxyMiddleware({
    target: BOOKING_SERVICE_URL,
    changeOrigin: true,
    onError: proxyErrorHandler("booking-service"),
  })
);

const socketProxy = createProxyMiddleware({
  target: REALTIME_SERVICE_URL,
  changeOrigin: true,
  ws: true,
  onError: proxyErrorHandler("realtime-service"),
});

app.use("/socket.io", socketProxy);

const server = http.createServer(app);
server.on("upgrade", socketProxy.upgrade);

server.listen(PORT, () => {
  console.log(`[API Gateway] Running on port ${PORT}`);
  console.log(`[API Gateway] Health: http://localhost:${PORT}/api/health`);
});
