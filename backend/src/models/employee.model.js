const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const ROLES = ["admin", "employee"];
const STATUSES = ["active", "inactive"];

function stripSensitiveFields(_doc, ret) {
  delete ret.password;
  delete ret.refreshTokenHash;
  delete ret.avatarFileId;
  delete ret.tokenVersion;
  delete ret.__v;
  return ret;
}

const employeeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [80, "Name must be at most 80 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters"],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ROLES,
        message: "Role must be admin or employee",
      },
      default: "employee",
    },
    jobTitle: {
      type: String,
      default: "",
      trim: true,
      maxlength: [80, "Job title must be at most 80 characters"],
    },
    bio: {
      type: String,
      default: "",
      trim: true,
      maxlength: [400, "Bio must be at most 400 characters"],
    },
    avatar: {
      type: String,
      default: "",
    },
    avatarFileId: {
      type: String,
      default: "",
      select: false,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: {
        values: STATUSES,
        message: "Status must be active or inactive",
      },
      default: "active",
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    refreshTokenHash: {
      type: String,
      default: "",
      select: false,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripSensitiveFields },
    toObject: { transform: stripSensitiveFields },
  }
);

employeeSchema.index({ department: 1, status: 1 });
employeeSchema.index({ role: 1, status: 1 });
employeeSchema.index({ createdAt: -1 });

// Mongoose 9 supports promise-returning async pre hooks without a `next` callback.
employeeSchema.pre("save", async function () {
  if (!this.isModified("password")) {
    return;
  }
  this.password = await bcrypt.hash(this.password, 10);
});

employeeSchema.methods.comparePassword = async function (plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

const Employee = mongoose.model("Employee", employeeSchema);

module.exports = Employee;
module.exports.ROLES = ROLES;
module.exports.STATUSES = STATUSES;
