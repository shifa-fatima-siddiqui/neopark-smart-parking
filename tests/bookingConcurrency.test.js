const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// Stub dependencies before requiring booking.service.js
const bookingsDb = [];
const locks = new Map();
const idemCache = new Map();
const enqueuedJobs = [];
const removedJobIds = [];

const stubModule = (relPath, exportsObj) => {
  const full = path.resolve(__dirname, "../services/booking-service", relPath);
  require.cache[full] = { id: full, filename: full, loaded: true, exports: exportsObj };
};

stubModule("src/config/redis.js", {
  async get(key) {
    return idemCache.get(key) || null;
  },
  async setex(key, _ttl, value) {
    idemCache.set(key, value);
    return "OK";
  },
});

stubModule("src/models/Booking.js", {
  findOne(query) {
    return {
      lean: async () =>
        bookingsDb.find(
          (b) =>
            b.slotId === query.slotId &&
            b.status === query.status &&
            b.startTime < query.startTime.$lt &&
            b.endTime > query.endTime.$gt
        ) || null,
    };
  },
  async findById(id) {
    return bookingsDb.find((b) => b._id === id) || null;
  },
  async create(doc) {
    const created = {
      ...doc,
      _id: `booking-${bookingsDb.length + 1}`,
      async save() {
        return this;
      },
      toObject() {
        return { ...this };
      },
    };
    bookingsDb.push(created);
    return created;
  },
});

stubModule("src/utils/redisLock.js", {
  async acquireLock(key) {
    if (locks.has(key)) return null;
    const token = `${Date.now()}-${Math.random()}`;
    locks.set(key, token);
    return token;
  },
  async releaseLock(key, token) {
    if (locks.get(key) === token) locks.delete(key);
  },
});

stubModule("src/queues/booking.queue.js", {
  JOB_TYPES: {
    BOOKING_CONFIRMATION: "BOOKING_CONFIRMATION",
    AUTO_CANCEL: "AUTO_CANCEL",
    AUTO_COMPLETE: "AUTO_COMPLETE",
  },
  bookingQueue: {
    add: async (payload, opts = {}) => {
      enqueuedJobs.push({ payload, opts });
      return {};
    },
    getJob: async (jobId) => ({
      id: jobId,
      async remove() {
        removedJobIds.push(jobId);
      },
    }),
  },
});

stubModule("src/utils/parkingClient.js", {
  async getSlotWithLot(slotId) {
    return {
      _id: slotId,
      slotNumber: "A-1",
      type: "ev",
      floor: 1,
      isActive: true,
      lotId: {
        _id: "lot-1",
        name: "Central Plaza",
        address: "MG Road",
        city: "Bengaluru",
        pricePerHour: 100,
        isActive: true,
      },
    };
  },
  async updateSlotStatus() {
    return { availableSlots: 9 };
  },
});

stubModule("src/utils/eventPublisher.js", {
  async publishSlotUpdate() {},
});

const mongoosePath = path.resolve(__dirname, "../services/booking-service/node_modules/mongoose/index.js");
require.cache[mongoosePath] = {
  id: mongoosePath,
  filename: mongoosePath,
  loaded: true,
  exports: { Types: { ObjectId: { isValid: (id) => /^[a-f0-9]{24}$/i.test(id) || /^booking-\d+$/.test(id) } } },
};

const Module = require("node:module");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === "mongoose") return mongoosePath;
  return origResolve.call(this, request, parent, isMain, options);
};

const { createBooking, confirmBooking } = require("../services/booking-service/src/services/booking.service");

describe("Booking Service Concurrency, Idempotency & Auto-Cancel", () => {
  const validSlotId = "507f1f77bcf86cd799439011";
  const user = { id: "user-1", name: "Test User", email: "test@neopark.io", role: "user" };

  beforeEach(() => {
    bookingsDb.length = 0;
    locks.clear();
    idemCache.clear();
    enqueuedJobs.length = 0;
    removedJobIds.length = 0;
  });

  it("prevents double-booking when 20 concurrent requests target the same slot", async () => {
    const now = Date.now();
    const startTime = new Date(now + 3600_000).toISOString();
    const endTime = new Date(now + 7200_000).toISOString();

    const outcomes = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        createBooking({ slotId: validSlotId, startTime, endTime, vehicleNumber: "KA01AB1234" }, user)
      )
    );

    const succeeded = outcomes.filter((o) => o.status === "fulfilled");
    const conflicts = outcomes.filter((o) => o.status === "rejected" && o.reason.statusCode === 409);

    assert.equal(succeeded.length, 1);
    assert.equal(conflicts.length, 19);
    assert.equal(succeeded[0].value.replayed, false);
    assert.equal(succeeded[0].value.booking.amount, 150); // 1 hr * 100 * 1.5 (EV)
    assert.equal(bookingsDb.length, 1);
  });

  it("replays cached booking on duplicate Idempotency-Key without creating a second booking", async () => {
    const now = Date.now();
    const startTime = new Date(now + 3600_000).toISOString();
    const endTime = new Date(now + 7200_000).toISOString();

    const first = await createBooking(
      { slotId: validSlotId, startTime, endTime, vehicleNumber: "KA01AB1234" },
      user,
      "idem-key-123"
    );
    const second = await createBooking(
      { slotId: validSlotId, startTime, endTime, vehicleNumber: "KA01AB1234" },
      user,
      "idem-key-123"
    );

    assert.equal(first.replayed, false);
    assert.equal(second.replayed, true);
    assert.equal(second.booking._id, first.booking._id);
    assert.equal(bookingsDb.length, 1);
  });

  it("enqueues AUTO_CANCEL for unconfirmed bookings and removes it on confirmBooking", async () => {
    const now = Date.now();
    const startTime = new Date(now + 3600_000).toISOString();
    const endTime = new Date(now + 7200_000).toISOString();

    const { booking } = await createBooking(
      { slotId: validSlotId, startTime, endTime },
      user
    );

    const types = enqueuedJobs.map((j) => j.payload.type);
    assert.ok(types.includes("BOOKING_CONFIRMATION"));
    assert.ok(types.includes("AUTO_COMPLETE"));
    assert.ok(types.includes("AUTO_CANCEL"));

    const confirmed = await confirmBooking(booking._id, user);
    assert.equal(confirmed.confirmed, true);
    assert.ok(removedJobIds.includes(`cancel-${booking._id}`));
  });

  it("rejects sequential overlapping booking with 409", async () => {
    const now = Date.now();
    const startTime = new Date(now + 3600_000).toISOString();
    const endTime = new Date(now + 7200_000).toISOString();

    await createBooking({ slotId: validSlotId, startTime, endTime }, user);

    await assert.rejects(
      () => createBooking({ slotId: validSlotId, startTime, endTime }, user),
      (err) => err.statusCode === 409 && /already booked/i.test(err.message)
    );
  });

  it("rejects bookings in the past with 400", async () => {
    const startTime = new Date(Date.now() - 3600_000).toISOString();
    const endTime = new Date(Date.now() + 3600_000).toISOString();

    await assert.rejects(
      () => createBooking({ slotId: validSlotId, startTime, endTime }, user),
      (err) => err.statusCode === 400 && /past/i.test(err.message)
    );
  });

  it("rejects invalid duration (start >= end) with 400", async () => {
    const ts = new Date(Date.now() + 3600_000).toISOString();

    await assert.rejects(
      () => createBooking({ slotId: validSlotId, startTime: ts, endTime: ts }, user),
      (err) => err.statusCode === 400 && /duration/i.test(err.message)
    );
  });
});
