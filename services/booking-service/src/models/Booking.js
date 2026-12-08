const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, "User ID is required"],
      index: true,
    },
    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, "Slot ID is required"],
      index: true,
    },
    lotId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, "Lot ID is required"],
      index: true,
    },
    vehicleNumber: {
      type: String,
      required: [true, "Vehicle number is required"],
      default: "UNKNOWN",
    },
    startTime: {
      type: Date,
      required: [true, "Start time is required"],
    },
    endTime: {
      type: Date,
      required: [true, "End time is required"],
    },
    status: {
      type: String,
      enum: {
        values: ["active", "completed", "cancelled"],
        message: "Status must be active, completed, or cancelled",
      },
      default: "active",
    },
    confirmed: {
      type: Boolean,
      default: false,
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0, "Amount cannot be negative"],
    },
    // Denormalized snapshots for microservice autonomy (avoids cross-DB populate)
    slotDetails: new mongoose.Schema(
      {
        slotNumber: String,
        type: { type: String },
        floor: Number,
      },
      { _id: false }
    ),
    lotDetails: new mongoose.Schema(
      {
        name: String,
        address: String,
        city: String,
      },
      { _id: false }
    ),
    userDetails: new mongoose.Schema(
      {
        name: String,
        email: String,
      },
      { _id: false }
    ),
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ slotId: 1, status: 1, startTime: 1, endTime: 1 });
bookingSchema.index({ lotId: 1, status: 1 });
bookingSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Booking", bookingSchema);
