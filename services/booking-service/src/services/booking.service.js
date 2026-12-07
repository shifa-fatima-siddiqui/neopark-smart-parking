const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const { acquireLock, releaseLock } = require("../utils/redisLock");
const { bookingQueue, JOB_TYPES } = require("../queues/booking.queue");
const { getSlotWithLot, updateSlotStatus } = require("../utils/parkingClient");
const { publishSlotUpdate } = require("../utils/eventPublisher");

const calculateAmount = (start, end, baseRate, slotType) => {
  const durationHrs = Math.ceil((end - start) / (1000 * 60 * 60));
  let multiplier = 1;
  if (slotType === "ev") multiplier = 1.5;
  if (slotType === "handicap") multiplier = 0.8;
  return durationHrs * baseRate * multiplier;
};

const hasOverlappingBooking = async (slotId, startTime, endTime) => {
  const conflict = await Booking.findOne({
    slotId,
    status: "active",
    startTime: { $lt: new Date(endTime) },
    endTime: { $gt: new Date(startTime) },
  }).lean();

  return !!conflict;
};

const formatBookingResponse = (b) => ({
  ...b,
  slotId: b.slotDetails
    ? { _id: b.slotId, ...b.slotDetails }
    : b.slotId,
  lotId: b.lotDetails
    ? { _id: b.lotId, ...b.lotDetails }
    : b.lotId,
  userId: b.userDetails
    ? { _id: b.userId, ...b.userDetails }
    : b.userId,
});

const createBooking = async (bookingData, requestingUser) => {
  const { slotId, startTime, endTime, vehicleNumber } = bookingData;

  if (!mongoose.Types.ObjectId.isValid(slotId)) {
    throw Object.assign(new Error("Invalid slot ID."), { statusCode: 400 });
  }

  const start = new Date(startTime);
  const end = new Date(endTime);

  if (isNaN(start) || isNaN(end) || start >= end) {
    throw Object.assign(new Error("Invalid duration."), { statusCode: 400 });
  }

  if (start < new Date()) {
    throw Object.assign(new Error("Cannot book in the past."), { statusCode: 400 });
  }

  // Fetch slot & lot from Parking Service
  const slot = await getSlotWithLot(slotId);
  if (!slot || !slot.isActive) {
    throw Object.assign(new Error("Slot is unavailable."), { statusCode: 404 });
  }

  const lot = slot.lotId;
  if (!lot || !lot.isActive) {
    throw Object.assign(new Error("Parking lot is closed."), { statusCode: 400 });
  }

  const lockKey = `lock:slot:${slotId}`;
  const lockValue = await acquireLock(lockKey);

  if (!lockValue) {
    throw Object.assign(new Error("Slot is being processed. Try again."), { statusCode: 409 });
  }

  try {
    const isConflict = await hasOverlappingBooking(slotId, start, end);
    if (isConflict) {
      throw Object.assign(new Error("Slot already booked for this time."), { statusCode: 409 });
    }

    const amount = calculateAmount(start, end, lot.pricePerHour, slot.type);

    const booking = await Booking.create({
      userId: requestingUser.id,
      slotId: slot._id,
      lotId: lot._id,
      startTime: start,
      endTime: end,
      vehicleNumber: vehicleNumber || "UNKNOWN",
      amount,
      status: "active",
      slotDetails: {
        slotNumber: slot.slotNumber,
        type: slot.type,
        floor: slot.floor,
      },
      lotDetails: {
        name: lot.name,
        address: lot.address,
        city: lot.city,
      },
      userDetails: {
        name: requestingUser.name || "",
        email: requestingUser.email || "",
      },
    });

    const statusUpdate = await updateSlotStatus(slotId, "booked");

    await publishSlotUpdate({
      lotId: lot._id,
      slotId: slot._id,
      status: "booked",
      availableSlots: statusUpdate?.availableSlots,
    });

    bookingQueue
      .add({
        type: JOB_TYPES.BOOKING_CONFIRMATION,
        data: { bookingId: booking._id.toString() },
      })
      .catch((err) => console.warn(`[Queue] Confirmation failed: ${err.message}`));

    const delayMs = Math.max(1000, end.getTime() - Date.now());
    bookingQueue
      .add(
        {
          type: JOB_TYPES.AUTO_COMPLETE,
          data: { bookingId: booking._id.toString() },
        },
        { delay: delayMs, jobId: `complete-${booking._id}` }
      )
      .catch((err) => console.warn(`[Queue] Expiry job failed: ${err.message}`));

    return formatBookingResponse(booking.toObject());
  } finally {
    await releaseLock(lockKey, lockValue);
  }
};

const getUserBookings = async (userId, query = {}) => {
  const { status, page = 1, limit = 10 } = query;

  // Sync any expired active bookings for this user
  const expiredBookings = await Booking.find({
    userId,
    status: "active",
    endTime: { $lt: new Date() },
  });

  if (expiredBookings.length > 0) {
    for (const booking of expiredBookings) {
      booking.status = "completed";
      await booking.save();

      try {
        const statusUpdate = await updateSlotStatus(booking.slotId.toString(), "available");
        await publishSlotUpdate({
          lotId: booking.lotId,
          slotId: booking.slotId,
          status: "available",
          availableSlots: statusUpdate?.availableSlots,
        });
      } catch (err) {
        console.warn(`[Cleanup] Failed to free slot ${booking.slotId}: ${err.message}`);
      }
    }
  }

  const filter = { userId };
  if (status) filter.status = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Number(limit) || 10);
  const skip = (pageNum - 1) * limitNum;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Booking.countDocuments(filter),
  ]);

  return {
    bookings: bookings.map(formatBookingResponse),
    total,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
};

const cancelBooking = async (bookingId, requestingUser) => {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    throw Object.assign(new Error("Invalid booking ID."), { statusCode: 400 });
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw Object.assign(new Error("Booking not found."), { statusCode: 404 });
  }

  const isOwner = booking.userId.toString() === requestingUser.id;
  const isAdmin = requestingUser.role === "admin";
  if (!isOwner && !isAdmin) {
    throw Object.assign(new Error("Access denied."), { statusCode: 403 });
  }

  if (booking.status !== "active") {
    throw Object.assign(new Error("Only active bookings can be cancelled."), { statusCode: 400 });
  }

  booking.status = "cancelled";
  await booking.save();

  const statusUpdate = await updateSlotStatus(booking.slotId.toString(), "available");
  await publishSlotUpdate({
    lotId: booking.lotId,
    slotId: booking.slotId,
    status: "available",
    availableSlots: statusUpdate?.availableSlots,
  });

  return formatBookingResponse(booking.toObject());
};

const getAllBookings = async (query = {}) => {
  const { page = 1, limit = 10 } = query;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Number(limit) || 10);
  const skip = (pageNum - 1) * limitNum;

  const [bookings, total] = await Promise.all([
    Booking.find({})
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Booking.countDocuments({}),
  ]);

  return {
    bookings: bookings.map(formatBookingResponse),
    total,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
};

module.exports = {
  createBooking,
  getUserBookings,
  cancelBooking,
  getAllBookings,
};
