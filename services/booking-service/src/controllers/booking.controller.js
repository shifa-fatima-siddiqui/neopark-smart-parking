const bookingService = require("../services/booking.service");
const { sendSuccess } = require("../utils/apiResponse");

const createBooking = async (req, res, next) => {
  try {
    const booking = await bookingService.createBooking(req.body, req.user);
    return sendSuccess(res, "Booking created successfully.", booking, 201);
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
  getUserBookings,
  cancelBooking,
  getAllBookings,
};
