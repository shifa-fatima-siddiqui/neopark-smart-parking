const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    slotId: { type: mongoose.Schema.Types.ObjectId, required: true },
    lotId: { type: mongoose.Schema.Types.ObjectId, required: true },
    vehicleNumber: { type: String, default: "UNKNOWN" },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    status: {
      type: String,
      enum: ["active", "completed", "cancelled"],
      default: "active",
    },
    confirmed: { type: Boolean, default: false },
    amount: { type: Number, required: true },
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
  { timestamps: true }
);

module.exports = mongoose.model("Booking", bookingSchema);
