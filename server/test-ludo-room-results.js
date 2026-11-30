const assert = require("assert");
const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { MongoMemoryServer } = require("mongodb-memory-server");
const http = require("http");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test_ludo_room_secret";
// Force local disk fallback for tests
delete process.env.CLOUDINARY_CLOUD_NAME;

const User = require("./models/User");
const Transaction = require("./models/Transaction");
const LudoMatch = require("./models/LudoMatch");
const LudoResult = require("./models/LudoResult");
const ludoRoutes = require("./routes/ludoRoutes");
const adminRoutes = require("./routes/adminRoutes");

async function jsonRequest(baseUrl, method, path, token, body) {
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

async function uploadScreenshot(baseUrl, path, token, filename, mimeType, content = "fake-png-bytes") {
  const form = new FormData();
  const blob = new Blob([content], { type: mimeType });
  form.append("screenshot", blob, filename);

  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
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
  app.use("/api/admin", adminRoutes);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const [player1, player2, outsider, adminUser] = await User.create([
      { name: "PlayerOne", phone: "9111111111", pin: "hashed", walletBalance: 200, role: "user" },
      { name: "PlayerTwo", phone: "9222222222", pin: "hashed", walletBalance: 200, role: "user" },
      { name: "Outsider", phone: "9333333333", pin: "hashed", walletBalance: 200, role: "user" },
      { name: "AdminUser", phone: "9999999999", pin: "hashed", walletBalance: 0, role: "admin" },
    ]);

    const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const p1Token = sign(player1);
    const p2Token = sign(player2);
    const outsiderToken = sign(outsider);
    const adminToken = sign(adminUser);

    // Create & join a ₹50 match (prizePool = ₹100)
    const createRes = await jsonRequest(baseUrl, "POST", "/ludo/matches", p1Token, { amount: 50 });
    assert.strictEqual(createRes.status, 201);
    const matchId = createRes.data.match._id;

    // Before joining: credentials not exposed in openMatches or room endpoint
    const openList = await jsonRequest(baseUrl, "GET", "/ludo/matches", p2Token);
    assert.strictEqual(openList.data.openMatches[0].roomId, undefined, "Room ID must not be exposed publicly");

    const joinRes = await jsonRequest(baseUrl, "POST", `/ludo/matches/${matchId}/join`, p2Token);
    assert.strictEqual(joinRes.status, 200);

    // 2. Before Player 1 starts match, Player 2 cannot get room credentials
    const preStartRoom = await jsonRequest(baseUrl, "GET", `/ludo/matches/${matchId}/room`, p2Token);
    assert.strictEqual(preStartRoom.status, 400, "Room details must not be available before Player 1 starts");

    // Non-creator cannot submit room credentials
    const p2RoomSubmit = await jsonRequest(baseUrl, "POST", `/ludo/matches/${matchId}/room`, p2Token, {
      roomId: "123456",
      roomPassword: "pass",
    });
    assert.strictEqual(p2RoomSubmit.status, 403, "Only match creator can submit room credentials");

    // 1. Player 1 submits room credentials -> IN_PROGRESS
    const p1RoomSubmit = await jsonRequest(baseUrl, "POST", `/ludo/matches/${matchId}/room`, p1Token, {
      roomId: "LUDO-8899",
      roomPassword: "4321",
    });
    assert.strictEqual(p1RoomSubmit.status, 200);
    assert.strictEqual(p1RoomSubmit.data.match.status, "IN_PROGRESS");
    assert.ok(p1RoomSubmit.data.match.startedAt, "startedAt must be recorded");
    console.log("✅ 1. Player 1 submitted room credentials & started match");

    // 2. Player 2 sees credentials after joining & match start
    const p2RoomGet = await jsonRequest(baseUrl, "GET", `/ludo/matches/${matchId}/room`, p2Token);
    assert.strictEqual(p2RoomGet.status, 200);
    assert.strictEqual(p2RoomGet.data.roomId, "LUDO-8899");
    assert.strictEqual(p2RoomGet.data.roomPassword, "4321");
    console.log("✅ 2. Player 2 accesses room credentials after joining & start");

    // 3. Non-participant cannot access credentials
    const outsiderRoomGet = await jsonRequest(baseUrl, "GET", `/ludo/matches/${matchId}/room`, outsiderToken);
    assert.strictEqual(outsiderRoomGet.status, 403, "Non-participant must be blocked from room credentials");
    console.log("✅ 3. Non-participant blocked from accessing room credentials");

    // Backend file type validation check (reject .txt)
    const badFileRes = await uploadScreenshot(
      baseUrl,
      `/ludo/matches/${matchId}/result`,
      p1Token,
      "fake.txt",
      "text/plain"
    );
    assert.strictEqual(badFileRes.status, 400, "Invalid file type must be rejected");

    // 6. Unauthorized user cannot submit screenshot
    const outsiderUpload = await uploadScreenshot(
      baseUrl,
      `/ludo/matches/${matchId}/result`,
      outsiderToken,
      "win.png",
      "image/png"
    );
    assert.strictEqual(outsiderUpload.status, 403, "Unauthorized user cannot submit result");
    console.log("✅ 6. Unauthorized user blocked from submitting screenshot");

    // 4 & 5. Both participants can upload result screenshots associated with correct matchId
    const p1Upload = await uploadScreenshot(
      baseUrl,
      `/ludo/matches/${matchId}/result`,
      p1Token,
      "p1-win.png",
      "image/png"
    );
    assert.strictEqual(p1Upload.status, 201);
    assert.strictEqual(String(p1Upload.data.result.matchId), matchId);
    assert.strictEqual(p1Upload.data.result.status, "PENDING");

    const p2Upload = await uploadScreenshot(
      baseUrl,
      `/ludo/matches/${matchId}/result`,
      p2Token,
      "p2-win.jpg",
      "image/jpeg"
    );
    assert.strictEqual(p2Upload.status, 201);
    assert.strictEqual(String(p2Upload.data.result.matchId), matchId);
    assert.strictEqual(p2Upload.data.result.status, "PENDING");
    console.log("✅ 4 & 5. Both participants uploaded screenshots linked to correct matchId");

    // 7. Admin can view uploaded screenshots; non-admin cannot
    const nonAdminList = await jsonRequest(baseUrl, "GET", "/admin/ludo-results", p1Token);
    assert.strictEqual(nonAdminList.status, 403);

    const adminList = await jsonRequest(baseUrl, "GET", "/admin/ludo-results", adminToken);
    assert.strictEqual(adminList.status, 200);
    assert.strictEqual(adminList.data.length, 2);
    assert.ok(adminList.data[0].screenshotUrl, "Screenshot URL present");
    console.log("✅ 7. Admin can view uploaded screenshots");

    // 8. Admin can reject a result
    const p2ResultId = p2Upload.data.result._id;
    const rejectRes = await jsonRequest(baseUrl, "PATCH", `/admin/ludo-results/${p2ResultId}/reject`, adminToken, {
      reason: "Blurry screenshot",
    });
    assert.strictEqual(rejectRes.status, 200);
    assert.strictEqual(rejectRes.data.result.status, "REJECTED");
    assert.strictEqual(rejectRes.data.result.rejectionReason, "Blurry screenshot");
    console.log("✅ 8. Admin rejected invalid result with reason");

    // 9. Admin approves Player 1's result & selects Player 1 as winner -> prize (₹100) credited once
    const p1ResultId = p1Upload.data.result._id;
    const approveRes = await jsonRequest(baseUrl, "PATCH", `/admin/ludo-results/${p1ResultId}/approve`, adminToken, {
      winnerId: String(player1._id),
    });
    assert.strictEqual(approveRes.status, 200);
    assert.strictEqual(approveRes.data.winnerNewBalance, 250); // 200 - 50 entry + 100 prize = 250

    const p1AfterWin = await User.findById(player1._id);
    assert.strictEqual(p1AfterWin.walletBalance, 250);

    const prizeTxs = await Transaction.find({ userId: player1._id, type: "prize_credit" });
    assert.strictEqual(prizeTxs.length, 1);
    assert.strictEqual(prizeTxs[0].amount, 100);
    console.log("✅ 9. Winner received ₹100 prize exactly once with transaction record");

    // 10. Repeated approval cannot cause duplicate payout
    const repeatApprove = await jsonRequest(baseUrl, "PATCH", `/admin/ludo-results/${p1ResultId}/approve`, adminToken, {
      winnerId: String(player1._id),
    });
    assert.strictEqual(repeatApprove.status, 409, "Repeated approval must be rejected with 409");
    assert.strictEqual((await User.findById(player1._id)).walletBalance, 250, "Balance must remain 250");
    console.log("✅ 10. Repeated approval blocked — no duplicate payout");

    console.log("\n🎉 ALL LUDO ROOM & RESULT VERIFICATION TESTS PASSED!");
  } finally {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error("❌ TEST FAILED:", err);
  process.exit(1);
});
