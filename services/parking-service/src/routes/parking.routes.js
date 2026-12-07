const express = require("express");
const router = express.Router();
const parkingController = require("../controllers/parking.controller");
const authMiddleware = require("../middlewares/auth.middleware");
const roleMiddleware = require("../middlewares/role.middleware");

router.get("/", parkingController.getAllParkingLots);
router.get("/:id", parkingController.getParkingLotById);
router.get("/:id/slots", parkingController.getSlotsForParkingLot);

router.post(
  "/",
  authMiddleware,
  roleMiddleware("admin"),
  parkingController.createParkingLot
);

router.put(
  "/slots/batch-type",
  authMiddleware,
  roleMiddleware("admin", "parking_manager"),
  parkingController.batchUpdateSlotTypes
);

router.put(
  "/:id",
  authMiddleware,
  roleMiddleware("admin", "parking_manager"),
  parkingController.updateParkingLot
);

router.delete(
  "/:id",
  authMiddleware,
  roleMiddleware("admin"),
  parkingController.deleteParkingLot
);

module.exports = router;
