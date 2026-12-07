const slotService = require("../services/slot.service");
const { sendSuccess } = require("../utils/apiResponse");

const createSlot = async (req, res, next) => {
  try {
    const slot = await slotService.createSlot(req.body, req.user);
    return sendSuccess(res, "Slot created successfully.", slot, 201);
  } catch (error) {
    next(error);
  }
};

const getSlotsByLot = async (req, res, next) => {
  try {
    const result = await slotService.getSlotsByLot(req.params.lotId, req.query);
    return sendSuccess(res, "Slots fetched.", result);
  } catch (error) {
    next(error);
  }
};

const getSlotById = async (req, res, next) => {
  try {
    const slot = await slotService.getSlotById(req.params.id);
    return sendSuccess(res, "Slot fetched.", slot);
  } catch (error) {
    next(error);
  }
};

const updateSlot = async (req, res, next) => {
  try {
    const slot = await slotService.updateSlot(req.params.id, req.body, req.user);
    return sendSuccess(res, "Slot updated.", slot);
  } catch (error) {
    next(error);
  }
};

const deleteSlot = async (req, res, next) => {
  try {
    await slotService.deleteSlot(req.params.id, req.user);
    return sendSuccess(res, "Slot deleted successfully.");
  } catch (error) {
    next(error);
  }
};

const updateSlotStatusInternal = async (req, res, next) => {
  try {
    const { status } = req.body;
    const result = await slotService.updateSlotStatusInternal(req.params.id, status);
    return sendSuccess(res, "Slot status updated.", result);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSlot,
  getSlotsByLot,
  getSlotById,
  updateSlot,
  deleteSlot,
  updateSlotStatusInternal,
};
