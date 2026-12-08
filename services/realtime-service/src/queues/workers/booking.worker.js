const { bookingQueue, JOB_TYPES } = require("../booking.queue");
const Booking = require("../../models/Booking");
const { emitSlotUpdate } = require("../../config/socket");
const { updateSlotStatus } = require("../../utils/parkingClient");

const handleBookingConfirmation = async ({ bookingId }) => {
  const booking = await Booking.findById(bookingId).lean();
  if (!booking) {
    console.warn(`[Worker] BOOKING_CONFIRMATION — booking ${bookingId} not found, skipping.`);
    return;
  }

  console.log("─────────────────────────────────────────────────");
  console.log("[Worker] BOOKING CONFIRMATION EMAIL SENT (Simulated)");
  console.log(`  To       : ${booking.userDetails?.email || "N/A"} (${booking.userDetails?.name || "User"})`);
  console.log(`  Lot      : ${booking.lotDetails?.name || booking.lotId}`);
  console.log(`  Slot     : ${booking.slotDetails?.slotNumber || booking.slotId} (${booking.slotDetails?.type || "regular"})`);
  console.log(`  From     : ${new Date(booking.startTime).toISOString()}`);
  console.log(`  To       : ${new Date(booking.endTime).toISOString()}`);
  console.log(`  Amount   : ₹${booking.amount}`);
  console.log(`  Booking  : ${booking._id}`);
  console.log("─────────────────────────────────────────────────");
};

const releaseBookingSlot = async (booking, targetStatus) => {
  if (booking.status !== "active") {
    console.log(
      `[Worker] ${targetStatus} — booking ${booking._id} already "${booking.status}", skipping.`
    );
    return;
  }

  booking.status = targetStatus;
  await booking.save();

  const statusUpdate = await updateSlotStatus(booking.slotId.toString(), "available");
  emitSlotUpdate(
    booking.lotId,
    booking.slotId,
    "available",
    statusUpdate?.availableSlots
  );

  console.log(`[Worker] Booking ${booking._id} marked "${targetStatus}" and slot freed.`);
};

const handleAutoCancel = async ({ bookingId }) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) return;
  if (booking.confirmed) {
    console.log(`[Worker] AUTO_CANCEL — booking ${booking._id} is already confirmed, skipping.`);
    return;
  }
  await releaseBookingSlot(booking, "cancelled");
};

const handleAutoComplete = async ({ bookingId }) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) return;
  await releaseBookingSlot(booking, "completed");
};

bookingQueue.process(async (job) => {
  const { type, data } = job.data;
  console.log(`[Worker] Processing ${type} for booking ${data?.bookingId}`);

  switch (type) {
    case JOB_TYPES.BOOKING_CONFIRMATION:
      await handleBookingConfirmation(data);
      break;
    case JOB_TYPES.AUTO_CANCEL:
      await handleAutoCancel(data);
      break;
    case JOB_TYPES.AUTO_COMPLETE:
      await handleAutoComplete(data);
      break;
    default:
      console.warn(`[Worker] Unknown job type: ${type}`);
  }
});

bookingQueue.on("error", (err) => {
  console.error(`[Worker] Queue error: ${err.message}`);
});

console.log("[Worker] Booking worker started — listening for jobs...");

module.exports = {};
