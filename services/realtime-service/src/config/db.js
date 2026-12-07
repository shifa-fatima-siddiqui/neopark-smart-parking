const mongoose = require("mongoose");

const connectDB = async () => {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/neopark_booking";
  const conn = await mongoose.connect(uri);
  console.log(`[Realtime Service] MongoDB connected: ${conn.connection.host}`);
};

module.exports = connectDB;
