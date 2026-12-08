const express = require("express");
const router = express.Router();
const bookingController = require("../controllers/booking.controller");
const authMiddleware = require("../middlewares/auth.middleware");
const roleMiddleware = require("../middlewares/role.middleware");

router.use(authMiddleware);

router.get("/my", bookingController.getUserBookings);
router.get("/", roleMiddleware("admin"), bookingController.getAllBookings);
router.post("/", bookingController.createBooking);
router.put("/:id/confirm", bookingController.confirmBooking);
router.put("/:id/cancel", bookingController.cancelBooking);

module.exports = router;
