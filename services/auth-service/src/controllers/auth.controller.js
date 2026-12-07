const authService = require("../services/auth.service");
const { sendSuccess } = require("../utils/apiResponse");

const register = async (req, res, next) => {
  try {
    const { name, email, password, phone, phoneNumber, vehicleNumber } = req.body;
    const result = await authService.register({
      name,
      email,
      password,
      phone,
      phoneNumber,
      vehicleNumber,
    });
    return sendSuccess(res, "Registration successful.", result, 201);
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login({ email, password });
    return sendSuccess(res, "Login successful.", result);
  } catch (error) {
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    await authService.logout(req.token);
    return sendSuccess(res, "Logged out successfully.");
  } catch (error) {
    next(error);
  }
};

const getProfile = async (req, res, next) => {
  try {
    const user = await authService.getProfile(req.user.id);
    return sendSuccess(res, "Profile fetched.", user);
  } catch (error) {
    next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const user = await authService.updateProfile(req.user.id, req.body);
    return sendSuccess(res, "Profile updated.", user);
  } catch (error) {
    next(error);
  }
};

const updatePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    await authService.updatePassword(req.user.id, { currentPassword, newPassword });
    return sendSuccess(res, "Password changed successfully.");
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  updatePassword,
};
