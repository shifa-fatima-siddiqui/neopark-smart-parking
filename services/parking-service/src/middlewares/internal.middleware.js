const { sendError } = require("../utils/apiResponse");

const internalMiddleware = (req, res, next) => {
  const expectedKey = process.env.INTERNAL_API_KEY || "neopark_internal_secret";
  const providedKey = req.headers["x-internal-key"];

  if (!providedKey || providedKey !== expectedKey) {
    return sendError(res, "Forbidden: invalid internal service key.", 403);
  }

  next();
};

module.exports = internalMiddleware;
