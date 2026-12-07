const express = require("express");
const router = express.Router();
const slotController = require("../controllers/slot.controller");
const authMiddleware = require("../middlewares/auth.middleware");
const roleMiddleware = require("../middlewares/role.middleware");

router.get("/lot/:lotId", slotController.getSlotsByLot);
router.get("/:id", slotController.getSlotById);

router.post(
  "/",
  authMiddleware,
  roleMiddleware("admin", "parking_manager"),
  slotController.createSlot
);

router.put(
  "/:id",
  authMiddleware,
  roleMiddleware("admin", "parking_manager"),
  slotController.updateSlot
);

router.delete(
  "/:id",
  authMiddleware,
  roleMiddleware("admin", "parking_manager"),
  slotController.deleteSlot
);

module.exports = router;
