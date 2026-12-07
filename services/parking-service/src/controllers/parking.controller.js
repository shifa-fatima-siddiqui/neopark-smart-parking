const parkingService = require("../services/parking.service");
const { sendSuccess } = require("../utils/apiResponse");
const Slot = require("../models/ParkingSlot");

const createParkingLot = async (req, res, next) => {
  try {
    const lot = await parkingService.createParkingLot(req.body);
    return sendSuccess(res, "Parking lot created successfully.", lot, 201);
  } catch (error) {
    next(error);
  }
};

const getAllParkingLots = async (req, res, next) => {
  try {
    const result = await parkingService.getAllParkingLots(req.query);
    return sendSuccess(res, "Parking lots fetched.", result);
  } catch (error) {
    next(error);
  }
};

const getParkingLotById = async (req, res, next) => {
  try {
    const lot = await parkingService.getParkingLotById(req.params.id);
    return sendSuccess(res, "Parking lot fetched.", lot);
  } catch (error) {
    next(error);
  }
};

const getSlotsForParkingLot = async (req, res, next) => {
  try {
    const parkingId = req.params.id;
    const slots = await Slot.find({ lotId: parkingId })
      .select("slotNumber status type floor isActive")
      .sort({ slotNumber: 1 })
      .lean();

    return sendSuccess(res, "Slots fetched successfully.", { slots });
  } catch (error) {
    next(error);
  }
};

const updateParkingLot = async (req, res, next) => {
  try {
    const updatedLot = await parkingService.updateParkingLot(
      req.params.id,
      req.body,
      req.user
    );

    return sendSuccess(res, "Parking lot updated successfully.", updatedLot);
  } catch (error) {
    next(error);
  }
};

const deleteParkingLot = async (req, res, next) => {
  try {
    await parkingService.deleteParkingLot(req.params.id);
    return sendSuccess(res, "Parking lot deleted successfully.");
  } catch (error) {
    next(error);
  }
};

const batchUpdateSlotTypes = async (req, res, next) => {
  try {
    const { slotIds, type } = req.body;

    if (!Array.isArray(slotIds) || slotIds.length === 0) {
      return res.status(400).json({ success: false, message: "slotIds array is required." });
    }

    if (!["regular", "ev", "handicap"].includes(type)) {
      return res.status(400).json({ success: false, message: "Invalid slot type." });
    }

    await Slot.updateMany({ _id: { $in: slotIds } }, { $set: { type } });
    return sendSuccess(res, `Updated ${slotIds.length} slots to ${type}.`);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createParkingLot,
  getAllParkingLots,
  getParkingLotById,
  batchUpdateSlotTypes,
  updateParkingLot,
  deleteParkingLot,
  getSlotsForParkingLot,
};
