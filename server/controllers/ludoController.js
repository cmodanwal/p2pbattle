const mongoose = require("mongoose");
const LudoMatch = require("../models/LudoMatch");
const LudoResult = require("../models/LudoResult");
const User = require("../models/User");
const Transaction = require("../models/Transaction");

const MIN_LUDO_ENTRY_FEE = 50;
const MATCH_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

// GET /api/ludo/matches
const getLudoMatches = async (req, res) => {
  try {
    const now = new Date();

    const openMatches = await LudoMatch.find({
      status: "OPEN",
      expiresAt: { $gt: now },
    })
      .select("-roomId -roomPassword")
      .populate("creatorId", "name")
      .sort({ createdAt: -1 });

    const rawMyMatches = await LudoMatch.find({
      $or: [{ creatorId: req.user._id }, { opponentId: req.user._id }],
    })
      .populate("creatorId", "name")
      .populate("opponentId", "name")
      .populate("winnerId", "name")
      .sort({ createdAt: -1 })
      .limit(20);

    const matchIds = rawMyMatches.map((m) => m._id);
    const results = await LudoResult.find({ matchId: { $in: matchIds } })
      .populate("uploadedBy", "name")
      .sort({ createdAt: -1 });

    const resultsByMatch = {};
    for (const r of results) {
      const key = String(r.matchId);
      if (!resultsByMatch[key]) resultsByMatch[key] = [];
      resultsByMatch[key].push(r);
    }

    const myMatches = rawMyMatches.map((m) => {
      const obj = m.toObject();
      // Only expose room credentials once match is IN_PROGRESS or COMPLETED
      if (!["IN_PROGRESS", "COMPLETED"].includes(obj.status)) {
        delete obj.roomId;
        delete obj.roomPassword;
      }
      const matchResults = resultsByMatch[String(m._id)] || [];
      obj.results = matchResults;
      obj.myResult =
        matchResults.find((r) => String(r.uploadedBy?._id || r.uploadedBy) === String(req.user._id)) ||
        null;
      return obj;
    });

    res.json({ openMatches, myMatches });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

// POST /api/ludo/matches
const createLudoMatch = async (req, res) => {
  const rawAmount = req.body.amount ?? req.body.entryFee;
  const entryFee = Number(rawAmount);

  if (!Number.isFinite(entryFee) || !Number.isInteger(entryFee) || entryFee < MIN_LUDO_ENTRY_FEE) {
    return res.status(400).json({
      message: `Minimum entry amount is ₹${MIN_LUDO_ENTRY_FEE} (whole rupees only).`,
    });
  }

  let deductedUser = null;
  try {
    // Atomic check-and-deduct: guarantees no negative balance or race overspend
    deductedUser = await User.findOneAndUpdate(
      { _id: req.user._id, walletBalance: { $gte: entryFee } },
      { $inc: { walletBalance: -entryFee } },
      { new: true }
    );

    if (!deductedUser) {
      return res.status(400).json({
        message: "Insufficient wallet balance. Please add funds.",
      });
    }

    const newBalance = deductedUser.walletBalance;
    const prevBalance = newBalance + entryFee;
    const expiresAt = new Date(Date.now() + MATCH_EXPIRY_MS);

    const tx = await Transaction.create({
      userId: req.user._id,
      type: "match_entry",
      amount: entryFee,
      prevBalance,
      newBalance,
      status: "completed",
      description: `Ludo match created (Entry: ₹${entryFee})`,
    });

    const match = await LudoMatch.create({
      creatorId: req.user._id,
      entryFee,
      prizePool: entryFee * 2,
      status: "OPEN",
      expiresAt,
      refundStatus: "NONE",
      creatorTransactionId: tx._id,
    });

    const populated = await LudoMatch.findById(match._id).populate("creatorId", "name");

    return res.status(201).json({
      message: `Ludo match created for ₹${entryFee}! Waiting for an opponent (expires in 10 mins).`,
      match: populated,
      newBalance,
    });
  } catch (err) {
    // Rollback wallet deduction if match/transaction creation failed
    if (deductedUser) {
      await User.findByIdAndUpdate(req.user._id, {
        $inc: { walletBalance: entryFee },
      }).catch(() => {});
    }
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

// POST /api/ludo/matches/:id/join
const joinLudoMatch = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid match ID" });
  }

  let deductedUser = null;
  let deductedAmount = 0;

  try {
    const match = await LudoMatch.findById(id);
    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    if (String(match.creatorId) === String(req.user._id)) {
      return res.status(400).json({ message: "You cannot join your own match" });
    }

    if (match.status !== "OPEN") {
      return res.status(400).json({ message: `Match is already ${match.status}` });
    }

    if (match.expiresAt <= new Date()) {
      return res.status(400).json({ message: "Match has expired" });
    }

    const entryFee = match.entryFee;

    // 1. Atomically deduct joining player's wallet balance
    deductedUser = await User.findOneAndUpdate(
      { _id: req.user._id, walletBalance: { $gte: entryFee } },
      { $inc: { walletBalance: -entryFee } },
      { new: true }
    );

    if (!deductedUser) {
      return res.status(400).json({
        message: "Insufficient wallet balance. Please add funds.",
      });
    }
    deductedAmount = entryFee;

    // 2. Atomically claim the OPEN match (prevents simultaneous joins)
    const matchedGame = await LudoMatch.findOneAndUpdate(
      {
        _id: match._id,
        status: "OPEN",
        opponentId: null,
        creatorId: { $ne: req.user._id },
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          opponentId: req.user._id,
          status: "MATCHED",
          startedAt: new Date(),
        },
      },
      { new: true }
    )
      .populate("creatorId", "name")
      .populate("opponentId", "name");

    if (!matchedGame) {
      // Another player joined first or match expired — rollback deduction
      await User.findByIdAndUpdate(req.user._id, {
        $inc: { walletBalance: deductedAmount },
      });
      return res.status(409).json({
        message: "Match is no longer available or was just joined by another player.",
      });
    }

    const newBalance = deductedUser.walletBalance;
    const prevBalance = newBalance + entryFee;

    const tx = await Transaction.create({
      userId: req.user._id,
      type: "match_entry",
      amount: entryFee,
      prevBalance,
      newBalance,
      status: "completed",
      description: `Joined Ludo match (Entry: ₹${entryFee})`,
    });

    matchedGame.opponentTransactionId = tx._id;
    await matchedGame.save();

    return res.status(200).json({
      message: `Joined Ludo match for ₹${entryFee}! Match is now LIVE.`,
      match: matchedGame,
      newBalance,
    });
  } catch (err) {
    if (deductedUser && deductedAmount > 0) {
      await User.findByIdAndUpdate(req.user._id, {
        $inc: { walletBalance: deductedAmount },
      }).catch(() => {});
    }
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

// POST /api/ludo/matches/:id/cancel
const cancelLudoMatch = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid match ID" });
  }

  try {
    const existing = await LudoMatch.findById(id);
    if (!existing) {
      return res.status(404).json({ message: "Match not found" });
    }

    const userIdStr = String(req.user._id);
    const isCreator = String(existing.creatorId) === userIdStr;
    const isOpponent = existing.opponentId && String(existing.opponentId) === userIdStr;

    if (!isCreator && !isOpponent) {
      return res.status(403).json({ message: "You are not a participant in this match." });
    }

    if (existing.status === "OPEN") {
      if (!isCreator) {
        return res.status(403).json({ message: "Only the match creator can cancel an open match." });
      }

      const cancelledMatch = await LudoMatch.findOneAndUpdate(
        {
          _id: id,
          creatorId: req.user._id,
          status: "OPEN",
          opponentId: null,
          refundStatus: "NONE",
        },
        {
          $set: {
            status: "CANCELLED",
            refundStatus: "REFUNDED",
            refundedAt: new Date(),
          },
        },
        { new: true }
      );

      if (!cancelledMatch) {
        return res.status(400).json({
          message: "Match cannot be cancelled (already matched, expired, or cancelled).",
        });
      }

      const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { $inc: { walletBalance: cancelledMatch.entryFee } },
        { new: true }
      );

      const newBalance = updatedUser.walletBalance;
      const prevBalance = newBalance - cancelledMatch.entryFee;

      const tx = await Transaction.create({
        userId: req.user._id,
        type: "match_refund",
        amount: cancelledMatch.entryFee,
        prevBalance,
        newBalance,
        status: "completed",
        description: `Refund for cancelled Ludo match (₹${cancelledMatch.entryFee})`,
      });

      cancelledMatch.refundTransactionId = tx._id;
      await cancelledMatch.save();

      return res.status(200).json({
        message: `Match cancelled and ₹${cancelledMatch.entryFee} refunded to your wallet.`,
        match: cancelledMatch,
        newBalance,
      });
    }

    if (existing.status === "MATCHED") {
      const cancelledMatch = await LudoMatch.findOneAndUpdate(
        {
          _id: id,
          status: "MATCHED",
          refundStatus: "NONE",
          $or: [{ creatorId: req.user._id }, { opponentId: req.user._id }],
        },
        {
          $set: {
            status: "CANCELLED",
            refundStatus: "REFUNDED",
            refundedAt: new Date(),
          },
        },
        { new: true }
      );

      if (!cancelledMatch) {
        return res.status(400).json({
          message: "Match cannot be cancelled (already started or cancelled).",
        });
      }

      const participantIds = [cancelledMatch.creatorId];
      if (cancelledMatch.opponentId) {
        participantIds.push(cancelledMatch.opponentId);
      }

      let callerNewBalance = null;
      let firstRefundTxId = null;

      for (const participantId of participantIds) {
        const updatedUser = await User.findByIdAndUpdate(
          participantId,
          { $inc: { walletBalance: cancelledMatch.entryFee } },
          { new: true }
        );
        if (!updatedUser) continue;

        const newBal = updatedUser.walletBalance;
        const prevBal = newBal - cancelledMatch.entryFee;

        const tx = await Transaction.create({
          userId: participantId,
          type: "match_refund",
          amount: cancelledMatch.entryFee,
          prevBalance: prevBal,
          newBalance: newBal,
          status: "completed",
          description: `Refund for cancelled Ludo match (₹${cancelledMatch.entryFee})`,
        });

        if (!firstRefundTxId) firstRefundTxId = tx._id;
        if (String(participantId) === userIdStr) {
          callerNewBalance = newBal;
        }
      }

      if (firstRefundTxId) {
        cancelledMatch.refundTransactionId = firstRefundTxId;
        await cancelledMatch.save();
      }

      return res.status(200).json({
        message: `Match cancelled and ₹${cancelledMatch.entryFee} refunded to both players' wallets.`,
        match: cancelledMatch,
        newBalance: callerNewBalance,
      });
    }

    return res.status(400).json({
      message: `Match cannot be cancelled once it is ${existing.status}.`,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

// POST /api/ludo/matches/:id/room — Player 1 submits Room ID & Password and starts match
const submitLudoRoom = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid match ID" });
  }

  const roomId = String(req.body.roomId || "").trim();
  const roomPassword = String(req.body.roomPassword || "").trim();

  if (!roomId || !roomPassword) {
    return res.status(400).json({ message: "Room ID and Password are both required." });
  }
  if (roomId.length > 60 || roomPassword.length > 60) {
    return res.status(400).json({ message: "Room ID or Password is too long." });
  }

  try {
    const match = await LudoMatch.findById(id);
    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    if (String(match.creatorId) !== String(req.user._id)) {
      return res.status(403).json({ message: "Only the match creator can submit room details." });
    }

    if (match.status !== "MATCHED" || !match.opponentId) {
      return res.status(400).json({
        message:
          match.status === "IN_PROGRESS"
            ? "Match has already started."
            : "Room details can only be submitted after an opponent joins.",
      });
    }

    const now = new Date();
    const updated = await LudoMatch.findOneAndUpdate(
      {
        _id: match._id,
        creatorId: req.user._id,
        status: "MATCHED",
        opponentId: { $ne: null },
      },
      {
        $set: {
          roomId,
          roomPassword,
          roomSubmittedAt: now,
          startedAt: now,
          status: "IN_PROGRESS",
        },
      },
      { new: true }
    )
      .populate("creatorId", "name")
      .populate("opponentId", "name");

    if (!updated) {
      return res.status(400).json({ message: "Unable to start match. Please refresh." });
    }

    return res.status(200).json({
      message: "Room details saved! Match is now IN PROGRESS.",
      match: updated,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

// GET /api/ludo/matches/:id/room — Only registered participants can access after start
const getLudoRoom = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid match ID" });
  }

  try {
    const match = await LudoMatch.findById(id);
    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    const userId = String(req.user._id);
    const isParticipant =
      String(match.creatorId) === userId || (match.opponentId && String(match.opponentId) === userId);

    if (!isParticipant) {
      return res.status(403).json({ message: "Access denied. You are not a participant in this match." });
    }

    if (!["IN_PROGRESS", "COMPLETED"].includes(match.status) || !match.roomId) {
      return res.status(400).json({ message: "Room details are not available yet." });
    }

    return res.status(200).json({
      matchId: match._id,
      status: match.status,
      roomId: match.roomId,
      roomPassword: match.roomPassword,
      startedAt: match.startedAt,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

// POST /api/ludo/matches/:id/result — Registered participant uploads screenshot for verification
const submitLudoResult = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid match ID" });
  }

  if (!req.file) {
    return res.status(400).json({ message: "Screenshot image (JPG, JPEG, PNG) is required." });
  }

  try {
    const match = await LudoMatch.findById(id);
    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    const userId = String(req.user._id);
    const isParticipant =
      String(match.creatorId) === userId || (match.opponentId && String(match.opponentId) === userId);

    if (!isParticipant) {
      return res.status(403).json({ message: "Not authorized to submit results for this match." });
    }

    if (!["MATCHED", "IN_PROGRESS"].includes(match.status)) {
      return res.status(400).json({
        message: `Cannot submit result for a match with status ${match.status}.`,
      });
    }

    if (match.payoutStatus === "PAID") {
      return res.status(400).json({ message: "This match has already been settled." });
    }

    // Prevent duplicate pending/approved submission by the same participant
    const existingSubmission = await LudoResult.findOne({
      matchId: match._id,
      uploadedBy: req.user._id,
      status: { $in: ["PENDING", "APPROVED"] },
    });

    if (existingSubmission) {
      return res.status(400).json({
        message: `You already have a ${existingSubmission.status} result submission for this match.`,
      });
    }

    const screenshotUrl =
      req.file.path && req.file.path.startsWith("http")
        ? req.file.path
        : `/uploads/ludo-results/${req.file.filename}`;

    const result = await LudoResult.create({
      matchId: match._id,
      uploadedBy: req.user._id,
      screenshotUrl,
      status: "PENDING",
    });

    return res.status(201).json({
      message: "Result screenshot submitted! Awaiting admin verification.",
      result,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

module.exports = {
  getLudoMatches,
  createLudoMatch,
  joinLudoMatch,
  cancelLudoMatch,
  submitLudoRoom,
  getLudoRoom,
  submitLudoResult,
};
