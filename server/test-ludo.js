const assert = require("assert");
const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { MongoMemoryServer } = require("mongodb-memory-server");
const http = require("http");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test_ludo_secret_key";

const User = require("./models/User");
const Transaction = require("./models/Transaction");
const LudoMatch = require("./models/LudoMatch");
const ludoRoutes = require("./routes/ludoRoutes");
const {
  processExpiredLudoMatches,
  startLudoExpirationWorker,
  stopLudoExpirationWorker,
} = require("./workers/ludoExpirationWorker");

async function request(baseUrl, method, path, token, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function runTests() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = express();
  app.use(express.json());
  app.use("/api/ludo", ludoRoutes);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/ludo`;

  try {
    // Seed 4 test users
    const [poorUser, creator, joiner1, joiner2] = await User.create([
      { name: "PoorPlayer", phone: "9000000001", pin: "hashedpin", walletBalance: 30 },
      { name: "CreatorPlayer", phone: "9000000002", pin: "hashedpin", walletBalance: 200 },
      { name: "JoinerOne", phone: "9000000003", pin: "hashedpin", walletBalance: 200 },
      { name: "JoinerTwo", phone: "9000000004", pin: "hashedpin", walletBalance: 200 },
    ]);

    const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const poorToken = sign(poorUser);
    const creatorToken = sign(creator);
    const joiner1Token = sign(joiner1);
    const joiner2Token = sign(joiner2);

    // 1. Player with insufficient balance cannot create a match
    const t1 = await request(baseUrl, "POST", "/matches", poorToken, { amount: 50 });
    assert.strictEqual(t1.status, 400, "Insufficient balance should return 400");
    const poorAfter = await User.findById(poorUser._id);
    assert.strictEqual(poorAfter.walletBalance, 30, "Poor user balance must remain 30");
    console.log("✅ 1. Insufficient balance rejected & balance unchanged");

    // 2 & 3. Player with sufficient balance can create a ₹50 match; deducted exactly once
    const t2 = await request(baseUrl, "POST", "/matches", creatorToken, { amount: 50 });
    assert.strictEqual(t2.status, 201, "Match creation should return 201");
    assert.strictEqual(t2.data.match.status, "OPEN");
    assert.strictEqual(t2.data.match.entryFee, 50);
    assert.strictEqual(t2.data.newBalance, 150);
    const creatorAfterCreate = await User.findById(creator._id);
    assert.strictEqual(creatorAfterCreate.walletBalance, 150, "Creator balance should be 150");
    const creatorEntryTxs = await Transaction.find({ userId: creator._id, type: "match_entry" });
    assert.strictEqual(creatorEntryTxs.length, 1, "Entry deducted exactly once");
    console.log("✅ 2 & 3. ₹50 match created & entry deducted exactly once");

    const match1Id = t2.data.match._id;

    // 6. Creator cannot join their own match
    const t6 = await request(baseUrl, "POST", `/matches/${match1Id}/join`, creatorToken);
    assert.strictEqual(t6.status, 400, "Creator cannot join own match");
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 150);
    console.log("✅ 6. Creator prevented from joining own match");

    // 4 & 5. Simultaneous join: two players race to join the same match
    const [j1Res, j2Res] = await Promise.all([
      request(baseUrl, "POST", `/matches/${match1Id}/join`, joiner1Token),
      request(baseUrl, "POST", `/matches/${match1Id}/join`, joiner2Token),
    ]);
    const statuses = [j1Res.status, j2Res.status].sort();
    assert.deepStrictEqual(statuses, [200, 409], "Exactly one join succeeds (200) and one fails (409)");

    const j1After = await User.findById(joiner1._id);
    const j2After = await User.findById(joiner2._id);
    assert.strictEqual(j1After.walletBalance + j2After.walletBalance, 350, "Only one joiner deducted ₹50 (200+150=350)");

    const matchedDoc = await LudoMatch.findById(match1Id);
    assert.strictEqual(matchedDoc.status, "MATCHED");
    assert.ok(matchedDoc.opponentId, "Opponent connected to match");
    assert.ok(matchedDoc.startedAt, "Match start time recorded");
    console.log("✅ 4 & 5. Simultaneous join handled atomically: 1 matched, 1 rejected & rolled back");

    // 7, 8, 9. Unjoined match expires after 10 mins, creator gets complete refund, refund cannot happen twice
    const t7 = await request(baseUrl, "POST", "/matches", creatorToken, { amount: 100 });
    assert.strictEqual(t7.status, 201);
    const match2Id = t7.data.match._id;
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 50); // 150 - 100 = 50

    // Simulate 10 minutes passing
    await LudoMatch.findByIdAndUpdate(match2Id, { expiresAt: new Date(Date.now() - 1000) });

    // Open matches list must not include expired match
    const listRes = await request(baseUrl, "GET", "/matches", joiner1Token);
    assert.strictEqual(
      listRes.data.openMatches.some((m) => m._id === match2Id),
      false,
      "Expired match must not appear in openMatches"
    );

    const workerRun1 = await processExpiredLudoMatches();
    assert.strictEqual(workerRun1.processed, 1, "Worker should process 1 expired match");

    const expiredDoc = await LudoMatch.findById(match2Id);
    assert.strictEqual(expiredDoc.status, "EXPIRED");
    assert.strictEqual(expiredDoc.refundStatus, "REFUNDED");
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 150, "Creator refunded ₹100 back to 150");

    const refundTxs = await Transaction.find({ userId: creator._id, type: "match_refund" });
    assert.strictEqual(refundTxs.length, 1, "1 refund transaction recorded");

    // Run worker again to verify idempotency (refund cannot happen twice)
    const workerRun2 = await processExpiredLudoMatches();
    assert.strictEqual(workerRun2.processed, 0, "Second run must process 0 matches");
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 150, "Balance must remain 150");
    console.log("✅ 7, 8 & 9. Unjoined match expired, creator refunded once, no double refund");

    // 10. Server restart does not prevent pending refunds
    const t10 = await request(baseUrl, "POST", "/matches", creatorToken, { amount: 50 });
    assert.strictEqual(t10.status, 201);
    const match3Id = t10.data.match._id;
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 100);

    // Simulate server down while match expired
    stopLudoExpirationWorker();
    await LudoMatch.findByIdAndUpdate(match3Id, { expiresAt: new Date(Date.now() - 5000) });

    // Simulate server restart calling startLudoExpirationWorker()
    startLudoExpirationWorker(60000);
    // Give immediate startup sweep a moment to finish
    await new Promise((r) => setTimeout(r, 300));
    stopLudoExpirationWorker();

    const restartedDoc = await LudoMatch.findById(match3Id);
    assert.strictEqual(restartedDoc.status, "EXPIRED", "Startup sweep expired pending match");
    assert.strictEqual(restartedDoc.refundStatus, "REFUNDED");
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 150, "Creator refunded after server restart");
    console.log("✅ 10. Server restart startup sweep processed pending refund");

    // 11. Creator can cancel OPEN match and restore wallet (repeat cancel blocked)
    const t11 = await request(baseUrl, "POST", "/matches", creatorToken, { amount: 50 });
    assert.strictEqual(t11.status, 201);
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 100);
    const openCancel = await request(baseUrl, "POST", `/matches/${t11.data.match._id}/cancel`, creatorToken);
    assert.strictEqual(openCancel.status, 200);
    assert.strictEqual(openCancel.data.newBalance, 150);
    assert.strictEqual((await User.findById(creator._id)).walletBalance, 150);
    const repeatOpenCancel = await request(baseUrl, "POST", `/matches/${t11.data.match._id}/cancel`, creatorToken);
    assert.strictEqual(repeatOpenCancel.status, 400);
    console.log("✅ 11. OPEN match cancelled & wallet restored once");

    // 12. Player can cancel MATCHED match before it starts -> both players refunded; IN_PROGRESS cancel blocked
    const creatorBalBefore = (await User.findById(creator._id)).walletBalance;
    const j1BalBefore = (await User.findById(joiner1._id)).walletBalance;

    const t12Create = await request(baseUrl, "POST", "/matches", creatorToken, { amount: 50 });
    assert.strictEqual(t12Create.status, 201);
    const match4Id = t12Create.data.match._id;

    const t12Join = await request(baseUrl, "POST", `/matches/${match4Id}/join`, joiner1Token);
    assert.strictEqual(t12Join.status, 200);

    // Non-participant cannot cancel
    const outsiderCancel = await request(baseUrl, "POST", `/matches/${match4Id}/cancel`, poorToken);
    assert.strictEqual(outsiderCancel.status, 403);

    // Opponent (or creator) cancels MATCHED match before starting -> both refunded
    const matchedCancel = await request(baseUrl, "POST", `/matches/${match4Id}/cancel`, joiner1Token);
    assert.strictEqual(matchedCancel.status, 200);
    assert.strictEqual(matchedCancel.data.match.status, "CANCELLED");
    assert.strictEqual(matchedCancel.data.match.refundStatus, "REFUNDED");
    assert.strictEqual((await User.findById(creator._id)).walletBalance, creatorBalBefore);
    assert.strictEqual((await User.findById(joiner1._id)).walletBalance, j1BalBefore);

    // Repeat cancel blocked
    const repeatMatchedCancel = await request(baseUrl, "POST", `/matches/${match4Id}/cancel`, creatorToken);
    assert.strictEqual(repeatMatchedCancel.status, 400);

    // IN_PROGRESS match cannot be cancelled
    const startMatch1 = await request(baseUrl, "POST", `/matches/${match1Id}/room`, creatorToken, {
      roomId: "123456",
      roomPassword: "pass",
    });
    assert.strictEqual(startMatch1.status, 200);
    const inProgCancel = await request(baseUrl, "POST", `/matches/${match1Id}/cancel`, creatorToken);
    assert.strictEqual(inProgCancel.status, 400);
    console.log("✅ 12. MATCHED match cancelled with both wallets restored & non-participant/repeat blocked");

    console.log("\n🎉 ALL 12 LUDO MATCHMAKING TESTS PASSED!");
  } finally {
    stopLudoExpirationWorker();
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error("❌ TEST FAILED:", err);
  process.exit(1);
});
