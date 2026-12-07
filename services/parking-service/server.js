require("dotenv").config();

const app = require("./src/app");
const connectDB = require("./src/config/db");
const redisClient = require("./src/config/redis");

const PORT = process.env.PORT || 5002;

const startServer = async () => {
  try {
    await connectDB();
    await redisClient.connect();

    app.listen(PORT, () => {
      console.log(`[Parking Service] Running on port ${PORT}`);
      console.log(`[Parking Service] Health: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("[Parking Service] Failed to start:", error.message);
    process.exit(1);
  }
};

startServer();
