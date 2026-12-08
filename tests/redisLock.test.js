const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// In-memory Redis stub supporting SET NX PX and Lua EVAL ownership release
const createInMemoryRedis = () => {
  const store = new Map();

  const cleanupIfExpired = (key) => {
    const entry = store.get(key);
    if (entry && entry.expiresAt <= Date.now()) {
      store.delete(key);
      return null;
    }
    return entry || null;
  };

  return {
    async set(key, value, mode, pxFlag, ttl) {
      cleanupIfExpired(key);
      if (mode === "NX" && store.has(key)) {
        return null;
      }
      const expiresAt = pxFlag === "PX" ? Date.now() + Number(ttl) : Infinity;
      store.set(key, { value, expiresAt });
      return "OK";
    },
    async get(key) {
      const entry = cleanupIfExpired(key);
      return entry ? entry.value : null;
    },
    async eval(_script, _numKeys, key, expectedValue) {
      const entry = cleanupIfExpired(key);
      if (entry && entry.value === expectedValue) {
        store.delete(key);
        return 1;
      }
      return 0;
    },
    clear() {
      store.clear();
    },
  };
};

const fakeRedis = createInMemoryRedis();
const redisConfigPath = require.resolve(
  path.resolve(__dirname, "../services/booking-service/src/config/redis.js")
);
require.cache[redisConfigPath] = {
  id: redisConfigPath,
  filename: redisConfigPath,
  loaded: true,
  exports: fakeRedis,
};

const { acquireLock, releaseLock } = require("../services/booking-service/src/utils/redisLock");

describe("Redis Distributed Lock (acquireLock / releaseLock)", () => {
  beforeEach(() => {
    fakeRedis.clear();
  });

  it("allows only 1 winner when 20 requests race for the same slot lock", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => acquireLock("lock:slot:slot-101", 5000))
    );
    const winners = results.filter(Boolean);
    const losers = results.filter((r) => r === null);

    assert.equal(winners.length, 1);
    assert.equal(losers.length, 19);
  });

  it("prevents a non-owner from releasing another request's lock", async () => {
    const ownerToken = await acquireLock("lock:slot:slot-102", 5000);
    assert.ok(ownerToken);

    await releaseLock("lock:slot:slot-102", "wrong-token");
    assert.equal(await fakeRedis.get("lock:slot:slot-102"), ownerToken);

    await releaseLock("lock:slot:slot-102", ownerToken);
    assert.equal(await fakeRedis.get("lock:slot:slot-102"), null);
  });

  it("auto-expires lock after TTL to recover from service crash", async () => {
    const token = await acquireLock("lock:slot:slot-103", 40);
    assert.ok(token);

    await new Promise((r) => setTimeout(r, 60));
    const reacquired = await acquireLock("lock:slot:slot-103", 5000);
    assert.ok(reacquired);
  });
});
