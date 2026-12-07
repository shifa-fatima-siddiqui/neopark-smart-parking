const express = require("express");
const router = express.Router();
const slotController = require("../controllers/slot.controller");
const internalMiddleware = require("../middlewares/internal.middleware");

router.use(internalMiddleware);

router.get("/slots/:id", slotController.getSlotById);
router.patch("/slots/:id/status", slotController.updateSlotStatusInternal);

module.exports = router;
