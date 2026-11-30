const LudoMatch = require("../models/LudoMatch");
const User = require("../models/User");
const Transaction = require("../models/Transaction");

let isProcessing = false;
let workerTimer = null;

/**
 * Finds all OPEN Ludo matches past their expiresAt deadline,
 * atomically marks them EXPIRED + REFUNDED, credits the creator's wallet,
 * and records a match_refund transaction.
 */
async function processExpiredLudoMatches() {
  if (isProcessing) return { processed: 0 };
  isProcessing = true;
  let processed = 0;

  try {
    const now = new Date();
    const candidates = await LudoMatch.find({
      status: "OPEN",
      refundStatus: "NONE",
      expiresAt: { $lte: now },
    }).select("_id");

    for (const candidate of candidates) {
      // Atomic state transition prevents double refunds across concurrent runs
      const expiredMatch = await LudoMatch.findOneAndUpdate(
        {
          _id: candidate._id,
          status: "OPEN",
          refundStatus: "NONE",
          expiresAt: { $lte: new Date() },
        },
        {
          $set: {
            status: "EXPIRED",
            refundStatus: "REFUNDED",
            refundedAt: new Date(),
          },
        },
        { new: true }
      );

      if (!expiredMatch) continue;

      const updatedUser = await User.findByIdAndUpdate(
        expiredMatch.creatorId,
        { $inc: { walletBalance: expiredMatch.entryFee } },
        { new: true }
      );

      if (updatedUser) {
        const newBalance = updatedUser.walletBalance;
        const prevBalance = newBalance - expiredMatch.entryFee;

        const tx = await Transaction.create({
          userId: expiredMatch.creatorId,
          type: "match_refund",
          amount: expiredMatch.entryFee,
          prevBalance,
          newBalance,
          status: "completed",
          description: `Auto-refund for expired Ludo match (₹${expiredMatch.entryFee})`,
        });

        await LudoMatch.findByIdAndUpdate(expiredMatch._id, {
          refundTransactionId: tx._id,
        });
      }

      processed += 1;
    }
  } catch (err) {
    console.error("Ludo expiration worker error:", err.message);
  } finally {
    isProcessing = false;
  }

  return { processed };
}

/**
 * Starts the background expiration worker.
 * Runs immediately on startup (recovering any matches that expired while server was down)
 * and polls at a fixed interval.
 */
function startLudoExpirationWorker(intervalMs = 10000) {
  if (workerTimer) return workerTimer;

  // Immediate startup sweep for server-restart resilience
  processExpiredLudoMatches();

  workerTimer = setInterval(() => {
    processExpiredLudoMatches();
  }, intervalMs);

  // Allow Node process to exit cleanly in tests if unref'd
  if (typeof workerTimer.unref === "function") {
    workerTimer.unref();
  }

  console.log(`⏱️ Ludo expiration worker started (interval: ${intervalMs}ms)`);
  return workerTimer;
}

function stopLudoExpirationWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}

module.exports = {
  processExpiredLudoMatches,
  startLudoExpirationWorker,
  stopLudoExpirationWorker,
};
