const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { calculateAmount, SLOT_TYPE_MULTIPLIERS } = require("../services/booking-service/src/utils/pricing");

describe("Dynamic Pricing (calculateAmount)", () => {
  const baseRate = 100;
  const start = new Date("2026-12-10T10:00:00Z");

  it("charges 1x baseRate per hour for regular slots", () => {
    const end = new Date("2026-12-10T12:00:00Z"); // 2 hours
    assert.equal(calculateAmount(start, end, baseRate, "regular"), 200);
  });

  it("charges 1.5x baseRate per hour for EV slots", () => {
    const end = new Date("2026-12-10T12:00:00Z"); // 2 hours
    assert.equal(calculateAmount(start, end, baseRate, "ev"), 300);
  });

  it("charges 0.8x baseRate per hour for handicap slots", () => {
    const end = new Date("2026-12-10T12:00:00Z"); // 2 hours
    assert.equal(calculateAmount(start, end, baseRate, "handicap"), 160);
  });

  it("rounds partial hours up using Math.ceil", () => {
    const end = new Date("2026-12-10T11:15:00Z"); // 1h 15m -> 2 hours
    assert.equal(calculateAmount(start, end, baseRate, "regular"), 200);
  });

  it("defaults to 1x multiplier for unknown slot types", () => {
    const end = new Date("2026-12-10T11:00:00Z"); // 1 hour
    assert.equal(SLOT_TYPE_MULTIPLIERS.regular, 1);
    assert.equal(calculateAmount(start, end, baseRate, "vip"), 100);
  });
});
