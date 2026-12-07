const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const redisClient = require("../config/redis");

const signToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      jti: crypto.randomUUID(),
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
};

const register = async ({ name, email, password, phone, phoneNumber, vehicleNumber }) => {
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    const error = new Error("Email is already registered.");
    error.statusCode = 409;
    throw error;
  }

  const user = await User.create({
    name,
    email,
    password,
    phoneNumber: phoneNumber || phone || "",
    vehicleNumber: vehicleNumber || "",
  });

  const token = signToken(user);
  user.password = undefined;

  return { token, user };
};

const login = async ({ email, password }) => {
  const user = await User.findOne({ email }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("Your account has been deactivated.");
    error.statusCode = 403;
    throw error;
  }

  const token = signToken(user);
  user.password = undefined;

  return { token, user };
};

const logout = async (token) => {
  const decoded = jwt.decode(token);

  if (decoded && decoded.exp && decoded.jti) {
    const ttl = decoded.exp - Math.floor(Date.now() / 1000);
    if (ttl > 0) {
      await redisClient.setex(`blacklist:jti:${decoded.jti}`, ttl, "blacklisted");
    }
  }
};

const getProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }
  return user;
};

const updateProfile = async (userId, updates) => {
  const allowedUpdates = {
    name: updates.name,
    phoneNumber: updates.phoneNumber,
    vehicleNumber: updates.vehicleNumber,
  };

  Object.keys(allowedUpdates).forEach(
    (key) => allowedUpdates[key] === undefined && delete allowedUpdates[key]
  );

  const user = await User.findByIdAndUpdate(userId, allowedUpdates, {
    new: true,
    runValidators: true,
  }).select("-password");

  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  return user;
};

const updatePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select("+password");

  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    const error = new Error("The current password you entered is incorrect.");
    error.statusCode = 401;
    throw error;
  }

  user.password = newPassword;
  await user.save();

  return { message: "Password updated successfully." };
};

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  updatePassword,
};
