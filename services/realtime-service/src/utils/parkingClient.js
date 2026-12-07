const axios = require("axios");

const PARKING_SERVICE_URL =
  process.env.PARKING_SERVICE_URL || "http://localhost:5002";
const INTERNAL_API_KEY =
  process.env.INTERNAL_API_KEY || "neopark_internal_secret";

const parkingApi = axios.create({
  baseURL: `${PARKING_SERVICE_URL}/internal`,
  headers: {
    "Content-Type": "application/json",
    "x-internal-key": INTERNAL_API_KEY,
  },
  timeout: 5000,
});

const updateSlotStatus = async (slotId, status) => {
  const res = await parkingApi.patch(`/slots/${slotId}/status`, { status });
  return res.data?.data;
};

module.exports = { updateSlotStatus };
