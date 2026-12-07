const jwt = require("jsonwebtoken");
const redisClient = require("../config/redis");
const { sendError } = require("../utils/apiResponse");

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return sendError(res, "Access denied. No token provided.", 401);
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const isBlacklisted = await redisClient.get(`blacklist:jti:${decoded.jti}`);
    if (isBlacklisted) {
      return sendError(res, "Token has been invalidated. Please login again.", 401);
    }

    req.user = decoded;
    req.token = token;
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return sendError(res, "Token expired. Please login again.", 401);
    }
    return sendError(res, "Invalid token.", 401);
  }
};

module.exports = authMiddleware;
