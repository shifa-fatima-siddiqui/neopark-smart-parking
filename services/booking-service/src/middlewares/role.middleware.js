const { sendError } = require("../utils/apiResponse");

const roleMiddleware = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, "Authentication required.", 401);
    }

    if (!allowedRoles.includes(req.user.role)) {
      return sendError(
        res,
        `Access denied. Required role: ${allowedRoles.join(" or ")}.`,
        403
      );
    }

    next();
  };
};

module.exports = roleMiddleware;
