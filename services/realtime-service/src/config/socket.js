const { Server } = require("socket.io");

let io = null;

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:3000",
      methods: ["GET", "POST"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  io.on("connection", (socket) => {
    console.log(`[Socket] Client connected — id: ${socket.id}`);

    socket.on("join:lot", ({ lotId }) => {
      if (!lotId) return;
      socket.join(`lot:${lotId}`);
      console.log(`[Socket] ${socket.id} joined lot:${lotId}`);
    });

    socket.on("leave:lot", ({ lotId }) => {
      if (!lotId) return;
      socket.leave(`lot:${lotId}`);
      console.log(`[Socket] ${socket.id} left lot:${lotId}`);
    });

    socket.on("join:user", ({ userId }) => {
      if (!userId) return;
      socket.join(`user:${userId}`);
    });

    socket.on("disconnect", (reason) => {
      console.log(`[Socket] Client disconnected — id: ${socket.id}, reason: ${reason}`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error("[Socket] getIO() called before initSocket().");
  }
  return io;
};

const emitSlotUpdate = (lotId, slotId, status, availableSlots) => {
  try {
    const ioInstance = getIO();
    const payload = {
      slotId: slotId.toString(),
      lotId: lotId.toString(),
      status,
      ...(availableSlots !== undefined && { availableSlots }),
    };

    // Broadcast to both the specific lot room and global listeners (e.g. Dashboard)
    ioInstance.to(`lot:${lotId}`).emit("slot:update", payload);
    ioInstance.emit("lot:availability", payload);
  } catch (err) {
    console.warn(`[Socket] emitSlotUpdate failed: ${err.message}`);
  }
};

module.exports = { initSocket, getIO, emitSlotUpdate };
