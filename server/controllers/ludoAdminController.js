const mongoose = require("mongoose");
const LudoMatch = require("../models/LudoMatch");
const LudoResult = require("../models/LudoResult");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const AdminActivityLog = require("../models/AdminActivityLog");

// GET /api/admin/ludo-results
const getLudoResults = async (req, res) => {
  try {
    const results = await LudoResult.find()
      .populate({
        path: "matchId",
        populate: [
          { path: "creatorId", select: "name phone" },
          { path: "opponentId", select: "name phone" },
          { path: "winnerId", select: "name phone" },
        ],
      })
      .populate("uploadedBy", "name phone")
      .populate("selectedWinnerId", "name phone")
      .populate("reviewedBy", "name")
      .sort({ createdAt: -1 });

    res.json(results);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

// PATCH /api/admin/ludo-results/:id/approve
const approveLudoResult = async (req, res) => {
  const { id } = req.params;
  const { winnerId } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid result ID" });
  }
  if (!winnerId || !mongoose.Types.ObjectId.isValid(winnerId)) {
    return res.status(400).json({ message: "Valid winnerId is required" });
  }

  try {
    const existingResult = await LudoResult.findById(id);
    if (!existingResult) {
      return res.status(404).json({ message: "Result submission not found" });
    }

    const match = await LudoMatch.findById(existingResult.matchId);
    if (!match) {
      return res.status(404).json({ message: "Associated Ludo match not found" });
    }

    const isValidWinner =
      String(match.creatorId) === String(winnerId) ||
      (match.opponentId && String(match.opponentId) === String(winnerId));

    if (!isValidWinner) {
      return res.status(400).json({ message: "Selected winner must be one of the two match participants." });
    }

    if (match.payoutStatus === "PAID" || match.status === "COMPLETED") {
      return res.status(409).json({ message: "Prize has already been paid out for this match." });
    }

    // 1. Atomically claim the PENDING result
    const approvedResult = await LudoResult.findOneAndUpdate(
      { _id: id, status: "PENDING" },
      {
        $set: {
          status: "APPROVED",
          selectedWinnerId: winnerId,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!approvedResult) {
      return res.status(409).json({ message: "This result submission has already been reviewed." });
    }

    // 2. Atomically claim the match payout (guarantees prize payout happens ONCE)
    const now = new Date();
    const settledMatch = await LudoMatch.findOneAndUpdate(
      {
        _id: match._id,
        payoutStatus: "NONE",
        status: { $in: ["MATCHED", "IN_PROGRESS"] },
      },
      {
        $set: {
          status: "COMPLETED",
          payoutStatus: "PAID",
          winnerId,
          paidAt: now,
        },
      },
      { new: true }
    );

    if (!settledMatch) {
      // Revert result back to REJECTED if another submission settled the match concurrently
      await LudoResult.findByIdAndUpdate(approvedResult._id, {
        status: "REJECTED",
        rejectionReason: "Match was already settled by another submission",
      });
      return res.status(409).json({ message: "Prize has already been paid out for this match." });
    }

    // 3. Atomically credit winning player's wallet
    const updatedWinner = await User.findByIdAndUpdate(
      winnerId,
      { $inc: { walletBalance: settledMatch.prizePool } },
      { new: true }
    );

    if (!updatedWinner) {
      return res.status(404).json({ message: "Winner user not found" });
    }

    const newBalance = updatedWinner.walletBalance;
    const prevBalance = newBalance - settledMatch.prizePool;

    const tx = await Transaction.create({
      userId: winnerId,
      type: "prize_credit",
      amount: settledMatch.prizePool,
      prevBalance,
      newBalance,
      status: "completed",
      adminId: req.user._id,
      description: `Ludo match prize payout (Match #${String(settledMatch._id).slice(-6)})`,
    });

    await LudoMatch.findByIdAndUpdate(settledMatch._id, {
      payoutTransactionId: tx._id,
    });

    // Reject any other pending result submissions for the same match
    await LudoResult.updateMany(
      { matchId: settledMatch._id, _id: { $ne: approvedResult._id }, status: "PENDING" },
      {
        $set: {
          status: "REJECTED",
          rejectionReason: "Match settled via another submission",
          reviewedBy: req.user._id,
          reviewedAt: now,
        },
      }
    );

    await AdminActivityLog.create({
      adminId: req.user._id,
      action: "APPROVE_LUDO_RESULT",
      targetType: "LudoMatch",
      targetId: settledMatch._id,
      details: {
        resultId: approvedResult._id,
        winnerId,
        prizePool: settledMatch.prizePool,
      },
    }).catch(() => {});

    return res.status(200).json({
      message: `Result approved! ₹${settledMatch.prizePool} credited to ${updatedWinner.name}.`,
      result: approvedResult,
      match: settledMatch,
      winnerNewBalance: newBalance,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

// PATCH /api/admin/ludo-results/:id/reject
const rejectLudoResult = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid result ID" });
  }

  const reason = String(req.body.reason || "").trim() || "Rejected by admin";

  try {
    const rejectedResult = await LudoResult.findOneAndUpdate(
      { _id: id, status: "PENDING" },
      {
        $set: {
          status: "REJECTED",
          rejectionReason: reason,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!rejectedResult) {
      return res.status(409).json({ message: "Result submission not found or already reviewed." });
    }

    await AdminActivityLog.create({
      adminId: req.user._id,
      action: "REJECT_LUDO_RESULT",
      targetType: "LudoResult",
      targetId: rejectedResult._id,
      details: { matchId: rejectedResult.matchId, reason },
    }).catch(() => {});

    return res.status(200).json({
      message: "Result submission rejected.",
      result: rejectedResult,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

module.exports = {
  getLudoResults,
  approveLudoResult,
  rejectLudoResult,
};
