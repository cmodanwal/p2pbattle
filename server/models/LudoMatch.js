const mongoose = require("mongoose");

const ludoMatchSchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    opponentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    entryFee: {
      type: Number,
      required: true,
      min: 50,
    },
    prizePool: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ["OPEN", "MATCHED", "IN_PROGRESS", "COMPLETED", "EXPIRED", "CANCELLED"],
      default: "OPEN",
    },
    roomId: {
      type: String,
      default: null,
      trim: true,
    },
    roomPassword: {
      type: String,
      default: null,
      trim: true,
    },
    roomSubmittedAt: {
      type: Date,
      default: null,
    },
    winnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    payoutStatus: {
      type: String,
      enum: ["NONE", "PAID"],
      default: "NONE",
    },
    payoutTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    refundStatus: {
      type: String,
      enum: ["NONE", "REFUNDED"],
      default: "NONE",
    },
    refundedAt: {
      type: Date,
      default: null,
    },
    creatorTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      default: null,
    },
    opponentTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      default: null,
    },
    refundTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      default: null,
    },
  },
  { timestamps: true }
);

ludoMatchSchema.index({ status: 1, expiresAt: 1 });
ludoMatchSchema.index({ creatorId: 1, createdAt: -1 });
ludoMatchSchema.index({ opponentId: 1, createdAt: -1 });

module.exports = mongoose.model("LudoMatch", ludoMatchSchema);
