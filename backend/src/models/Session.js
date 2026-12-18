import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    problem: {
      type: String,
      required: true,
    },
    difficulty: {
      type: String,
      enum: ["easy", "medium", "hard"],
      required: true,
    },
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    status: {
      type: String,
      enum: ["open", "in-progress", "completed", "cancelled"],
      default: "open",
    },
    pendingRequests: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    callId: {
      type: String,
      required: true,
    },
    submissionResults: {
      code: { type: String, default: "" },
      language: { type: String, default: "javascript" },
      status: { type: String, enum: ["idle", "running", "passed", "failed", "error"], default: "idle" },
      passedTests: { type: Number, default: 0 },
      totalTests: { type: Number, default: 0 },
      output: { type: String, default: "" },
      runtime: { type: String, default: "" },
      memory: { type: String, default: "" },
      updatedAt: { type: Date, default: Date.now },
    },
  },
  { timestamps: true }
);

sessionSchema.index({ status: 1, createdAt: -1 });
sessionSchema.index({ host: 1, status: 1, createdAt: -1 });
sessionSchema.index({ participant: 1, status: 1, createdAt: -1 });
sessionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

const Session = mongoose.model("Session", sessionSchema);

export default Session;