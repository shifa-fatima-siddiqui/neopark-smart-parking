const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");

const blacklistStore = new Map();
const fakeRedis = {
  async get(key) {
    return blacklistStore.get(key) || null;
  },
  async setex(key, ttl, val) {
    blacklistStore.set(key, { ttl, val });
  },
};

const redisPath = path.resolve(__dirname, "../services/booking-service/src/config/redis.js");
require.cache[redisPath] = { id: redisPath, filename: redisPath, loaded: true, exports: fakeRedis };

const jwtPath = path.resolve(__dirname, "../services/booking-service/node_modules/jsonwebtoken/index.js");
require.cache[jwtPath] = {
  id: jwtPath,
  filename: jwtPath,
  loaded: true,
  exports: {
    verify(token) {
      if (token === "expired-token") {
        const err = new Error("jwt expired");
        err.name = "TokenExpiredError";
        throw err;
      }
      if (token === "valid-token") {
        return { id: "u1", role: "user", jti: "jti-123" };
      }
      throw new Error("invalid token");
    },
  },
};

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === "jsonwebtoken") return jwtPath;
  return origResolve.call(this, request, parent, isMain, options);
};

const authMiddleware = require("../services/booking-service/src/middlewares/auth.middleware");

const createMockRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
};

describe("JWT Auth Middleware & Redis Blacklist", () => {
  beforeEach(() => {
    blacklistStore.clear();
  });

  it("allows valid non-blacklisted JWT", async () => {
    const req = { headers: { authorization: "Bearer valid-token" } };
    const res = createMockRes();
    let nextCalled = false;

    await authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.id, "u1");
  });

  it("rejects blacklisted JWT with 401", async () => {
    await fakeRedis.setex("blacklist:jti:jti-123", 3600, "blacklisted");
    const req = { headers: { authorization: "Bearer valid-token" } };
    const res = createMockRes();
    let nextCalled = false;

    await authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /invalidated/i);
  });

  it("rejects expired JWT with 401", async () => {
    const req = { headers: { authorization: "Bearer expired-token" } };
    const res = createMockRes();

    await authMiddleware(req, res, () => {});
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /expired/i);
  });
});
