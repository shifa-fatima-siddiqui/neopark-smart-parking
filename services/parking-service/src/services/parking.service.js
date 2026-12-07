const mongoose = require("mongoose");
const ParkingLot = require("../models/parking.model");
const ParkingSlot = require("../models/ParkingSlot");
const redisClient = require("../config/redis");

const CACHE_TTL = 60;
const getCacheKey = (lotId) => `lot:summary:${lotId}`;

const setLotCache = async (lotId, data) => {
  try {
    await redisClient.setex(getCacheKey(lotId), CACHE_TTL, JSON.stringify(data));
  } catch (err) {
    console.warn(`[Cache] Set failed: ${err.message}`);
  }
};

const getLotCache = async (lotId) => {
  try {
    const cached = await redisClient.get(getCacheKey(lotId));
    return cached ? JSON.parse(cached) : null;
  } catch (err) {
    console.warn(`[Cache] Get failed: ${err.message}`);
    return null;
  }
};

const invalidateLotCache = async (lotId) => {
  try {
    await redisClient.del(getCacheKey(lotId));
    await redisClient.del(`slots:lot:${lotId}`);
  } catch (err) {
    console.warn(`[Cache] Invalidate failed: ${err.message}`);
  }
};

const createParkingLot = async (lotData) => {
  if (
    !lotData.location ||
    !Array.isArray(lotData.location.coordinates) ||
    lotData.location.coordinates.length !== 2
  ) {
    const error = new Error("Invalid location coordinates");
    error.statusCode = 400;
    throw error;
  }

  lotData.availableSlots = lotData.totalSlots;
  const lot = await ParkingLot.create(lotData);

  if (lotData.totalSlots && lotData.totalSlots > 0) {
    const slotsToCreate = [];
    const evCount = parseInt(lotData.evSlots, 10) || 0;
    const handicapCount = parseInt(lotData.handicapSlots, 10) || 0;

    for (let i = 1; i <= lotData.totalSlots; i++) {
      let slotType = "regular";
      if (i <= handicapCount) {
        slotType = "handicap";
      } else if (i <= handicapCount + evCount) {
        slotType = "ev";
      }

      slotsToCreate.push({
        lotId: lot._id,
        slotNumber: `A-${i.toString().padStart(2, "0")}`,
        type: slotType,
        status: "available",
        floor: 1,
      });
    }

    if (slotsToCreate.length > 0) {
      await ParkingSlot.insertMany(slotsToCreate);
    }
  }

  return lot;
};

const getAllParkingLots = async (query = {}) => {
  const { city, isActive, page = 1, limit = 10 } = query;

  const filter = {};
  if (city) filter.city = city.toLowerCase();
  if (isActive !== undefined) filter.isActive = isActive === "true";

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Number(limit) || 10);
  const skip = (pageNum - 1) * limitNum;

  const [lots, total] = await Promise.all([
    ParkingLot.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    ParkingLot.countDocuments(filter),
  ]);

  return {
    lots,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
};

const getParkingLotById = async (lotId) => {
  if (!mongoose.Types.ObjectId.isValid(lotId)) {
    const error = new Error("Invalid parking lot ID");
    error.statusCode = 400;
    throw error;
  }

  const cached = await getLotCache(lotId);
  if (cached) return cached;

  const lot = await ParkingLot.findById(lotId).lean();
  if (!lot) {
    const error = new Error("Parking lot not found.");
    error.statusCode = 404;
    throw error;
  }

  await setLotCache(lotId, lot);
  return lot;
};

const updateParkingLot = async (lotId, updates, requestingUser) => {
  if (!mongoose.Types.ObjectId.isValid(lotId)) {
    const error = new Error("Invalid parking lot ID");
    error.statusCode = 400;
    throw error;
  }

  const lot = await ParkingLot.findById(lotId);
  if (!lot) {
    const error = new Error("Parking lot not found.");
    error.statusCode = 404;
    throw error;
  }

  if (requestingUser.role === "parking_manager") {
    const managerId = lot.managerId?._id || lot.managerId;
    if (!managerId || managerId.toString() !== requestingUser.id) {
      const error = new Error("Access denied. Not your parking lot.");
      error.statusCode = 403;
      throw error;
    }
    delete updates.managerId;
  }

  if (updates.totalSlots && Number(updates.totalSlots) !== lot.totalSlots) {
    const newTotal = parseInt(updates.totalSlots, 10);
    const oldTotal = lot.totalSlots;

    if (newTotal > oldTotal) {
      const extraSlots = [];
      for (let i = oldTotal + 1; i <= newTotal; i++) {
        extraSlots.push({
          lotId: lot._id,
          slotNumber: `A-${i.toString().padStart(2, "0")}`,
          type: "regular",
          status: "available",
          floor: 1,
        });
      }
      await ParkingSlot.insertMany(extraSlots);
      updates.availableSlots = lot.availableSlots + (newTotal - oldTotal);
    } else {
      delete updates.totalSlots;
    }
  }

  const updatedLot = await ParkingLot.findByIdAndUpdate(
    lotId,
    { $set: updates },
    { new: true, runValidators: true }
  ).lean();

  await invalidateLotCache(lotId);
  return updatedLot;
};

const deleteParkingLot = async (lotId) => {
  if (!mongoose.Types.ObjectId.isValid(lotId)) {
    const error = new Error("Invalid parking lot ID");
    error.statusCode = 400;
    throw error;
  }

  const lot = await ParkingLot.findByIdAndDelete(lotId).lean();
  if (!lot) {
    const error = new Error("Parking lot not found.");
    error.statusCode = 404;
    throw error;
  }

  await ParkingSlot.deleteMany({ lotId });
  await invalidateLotCache(lotId);
  return lot;
};

module.exports = {
  createParkingLot,
  getAllParkingLots,
  getParkingLotById,
  updateParkingLot,
  deleteParkingLot,
  invalidateLotCache,
};
