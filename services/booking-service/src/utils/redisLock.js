const redisClient = require("../config/redis");

const RELEASE_LOCK_SCRIPT = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  else
    return 0
  end
`;

const acquireLock = async (key, ttl = 5000) => {
  const value = `${Date.now()}-${Math.random()}`;
  const result = await redisClient.set(key, value, "NX", "PX", ttl);
  return result === "OK" ? value : null;
};

const releaseLock = async (key, value) => {
  try {
    await redisClient.eval(RELEASE_LOCK_SCRIPT, 1, key, value);
  } catch (err) {
    console.warn(`[Lock] Release failed: ${err.message}`);
  }
};

module.exports = { acquireLock, releaseLock };
