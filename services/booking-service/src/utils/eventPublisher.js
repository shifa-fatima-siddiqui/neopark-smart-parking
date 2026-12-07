const redisClient = require("../config/redis");

const CHANNEL = "neopark:events";

const publishSlotUpdate = async ({ lotId, slotId, status, availableSlots }) => {
  try {
    const payload = JSON.stringify({
      event: "slot:update",
      data: {
        lotId: lotId.toString(),
        slotId: slotId.toString(),
        status,
        availableSlots,
      },
    });
    await redisClient.publish(CHANNEL, payload);
  } catch (err) {
    console.warn(`[EventPublisher] Failed to publish slot:update: ${err.message}`);
  }
};

module.exports = { publishSlotUpdate };
