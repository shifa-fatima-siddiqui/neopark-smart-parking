const SLOT_TYPE_MULTIPLIERS = {
  regular: 1,
  ev: 1.5,
  handicap: 0.8,
};

/**
 * Calculates booking price from duration (rounded up to whole hours),
 * lot hourly base rate, and slot type multiplier.
 */
const calculateAmount = (start, end, baseRate, slotType = "regular") => {
  const durationHrs = Math.ceil((end - start) / (1000 * 60 * 60));
  const multiplier = SLOT_TYPE_MULTIPLIERS[slotType] ?? 1;
  return durationHrs * baseRate * multiplier;
};

module.exports = { calculateAmount, SLOT_TYPE_MULTIPLIERS };
