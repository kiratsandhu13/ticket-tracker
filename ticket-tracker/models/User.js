const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

// user = own tickets, staff = everything
const ROLES = ["user", "staff"];

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "Username is required"],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, "Username must be at least 3 characters"],
      maxlength: [20, "Username can be at most 20 characters"],
      match: [/^[a-z0-9_]+$/, "Username can only use letters, numbers and _"],
    },
    displayName: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [40, "Name can be at most 40 characters"],
    },
    // only the hash is saved
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: "user" },
    lastLoginAt: Date,
    loginCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

// bcrypt does the salt
userSchema.statics.hashPassword = function (password) {
  return bcrypt.hash(password, 10);
};

// check password
userSchema.methods.checkPassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

const User = mongoose.model("User", userSchema);
User.ROLES = ROLES;

module.exports = User;
