const bookingService = require("../services/booking.service");
const { sendSuccess } = require("../utils/apiResponse");

const createBooking = async (req, res, next) => {
  try {
    const idempotencyKey = req.get("Idempotency-Key");
    const result = await bookingService.createBooking(req.body, req.user, idempotencyKey);
    const statusCode = result.replayed ? 200 : 201;
    return sendSuccess(
      res,
      result.replayed ? "Booking already created (idempotent replay)." : "Booking created successfully.",
      result.booking,
      statusCode
    );
  } catch (error) {
    next(error);
  }
};

const confirmBooking = async (req, res, next) => {
  try {
    const booking = await bookingService.confirmBooking(req.params.id, req.user);
    return sendSuccess(res, "Booking confirmed.", booking);
  } catch (error) {
    next(error);
  }
};

const getUserBookings = async (req, res, next) => {
  try {
    const result = await bookingService.getUserBookings(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      message: "Bookings fetched.",
      data: result.bookings,
      total: result.total,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const cancelBooking = async (req, res, next) => {
  try {
    const booking = await bookingService.cancelBooking(req.params.id, req.user);
    return sendSuccess(res, "Booking cancelled.", booking);
  } catch (error) {
    next(error);
  }
};

const getAllBookings = async (req, res, next) => {
  try {
    const result = await bookingService.getAllBookings(req.query);
    return res.status(200).json({
      success: true,
      message: "All bookings fetched successfully",
      data: result.bookings,
      bookings: result.bookings,
      total: result.total,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBooking,
  confirmBooking,
  getUserBookings,
  cancelBooking,
  getAllBookings,
};
