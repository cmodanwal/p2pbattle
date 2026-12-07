const assert = require("assert");
const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { MongoMemoryServer } = require("mongodb-memory-server");
const http = require("http");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test_qr_payment_secret";
// Ensure Cloudinary fallback path (MongoDB Data URI) is tested
delete process.env.CLOUDINARY_CLOUD_NAME;
delete process.env.CLOUDINARY_API_KEY;
delete process.env.CLOUDINARY_API_SECRET;

const User = require("./models/User");
const Transaction = require("./models/Transaction");
const PlatformSettings = require("./models/PlatformSettings");
const authRoutes = require("./routes/authRoutes");
const walletRoutes = require("./routes/walletRoutes");
const adminRoutes = require("./routes/adminRoutes");
const settingsRoutes = require("./routes/settingsRoutes");

async function jsonRequest(baseUrl, method, path, token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function uploadQr(baseUrl, token, { filename, mimeType, content, isActive, instructions }) {
  const form = new FormData();
  if (filename && content !== undefined) {
    const blob = new Blob([content], { type: mimeType });
    form.append("qrImage", blob, filename);
  }
  if (isActive !== undefined) form.append("isActive", String(isActive));
  if (instructions !== undefined) form.append("instructions", instructions);

  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}/admin/payment-qr`, {
    method: "PUT",
    headers,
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
  app.use("/api/auth", authRoutes);
  app.use("/api/wallet", walletRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/settings", settingsRoutes);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const [player1, player2, adminUser] = await User.create([
      { name: "PlayerOne", phone: "9000011111", pin: "hashed", walletBalance: 0, upiId: "p1@upi", role: "user" },
      { name: "PlayerTwo", phone: "9000022222", pin: "hashed", walletBalance: 500, upiId: "p2@ybl", role: "user" },
      { name: "AdminOne", phone: "9999900000", pin: "hashed", walletBalance: 0, role: "admin" },
    ]);

    const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const p1Token = sign(player1);
    const p2Token = sign(player2);
    const adminToken = sign(adminUser);

    // 0. Before any QR is uploaded, public settings reports inactive and deposit submission is blocked
    const initialPublic = await jsonRequest(baseUrl, "GET", "/settings/public");
    assert.strictEqual(initialPublic.status, 200);
    assert.strictEqual(initialPublic.data.paymentQrActive, false);
    assert.strictEqual(initialPublic.data.paymentQrUrl, null);

    const blockedDeposit = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p1Token, {
      amount: 100,
      utr: "UTR123456789",
    });
    assert.strictEqual(blockedDeposit.status, 400, "Deposit must be blocked when no active QR exists");
    console.log("✅ 0. Inactive/missing QR blocks deposit submission cleanly");

    // 3. Unauthorized users cannot change QR code
    const unauthQr = await uploadQr(baseUrl, null, {
      filename: "qr.png",
      mimeType: "image/png",
      content: "fake-png-1",
      isActive: true,
    });
    assert.strictEqual(unauthQr.status, 401, "Unauthenticated user rejected with 401");

    const playerQrAttempt = await uploadQr(baseUrl, p1Token, {
      filename: "qr.png",
      mimeType: "image/png",
      content: "fake-png-1",
      isActive: true,
    });
    assert.strictEqual(playerQrAttempt.status, 403, "Non-admin user rejected with 403");
    console.log("✅ 3. Unauthorized users cannot upload or modify QR code");

    // 1. Admin can upload QR code (plus invalid file type check)
    const badQrUpload = await uploadQr(baseUrl, adminToken, {
      filename: "bad.txt",
      mimeType: "text/plain",
      content: "not-an-image",
      isActive: true,
    });
    assert.strictEqual(badQrUpload.status, 400, "Non-image file rejected");

    const upload1 = await uploadQr(baseUrl, adminToken, {
      filename: "phonepe-qr-1.png",
      mimeType: "image/png",
      content: "fake-qr-image-bytes-v1",
      isActive: true,
      instructions: "Scan via PhonePe and enter 12-digit UTR.",
    });
    assert.strictEqual(upload1.status, 200);
    assert.strictEqual(upload1.data.isActive, true);
    assert.strictEqual(upload1.data.storageType, "mongodb-data-uri");
    assert.ok(upload1.data.qrImageUrl.startsWith("data:image/png;base64,"));
    const firstQrUrl = upload1.data.qrImageUrl;
    console.log("✅ 1. Admin uploaded QR code & persisted in MongoDB Data URI");

    // 2. Admin can replace QR code (and deactivate/reactivate)
    const upload2 = await uploadQr(baseUrl, adminToken, {
      filename: "phonepe-qr-2.webp",
      mimeType: "image/webp",
      content: "fake-qr-image-bytes-v2-replaced",
      isActive: true,
    });
    assert.strictEqual(upload2.status, 200);
    assert.ok(upload2.data.qrImageUrl.startsWith("data:image/webp;base64,"));
    assert.notStrictEqual(upload2.data.qrImageUrl, firstQrUrl, "Replaced QR URL must differ");

    // Test deactivate -> public hides QR -> reactivate -> public shows QR
    const deactivate = await uploadQr(baseUrl, adminToken, { isActive: false });
    assert.strictEqual(deactivate.status, 200);
    assert.strictEqual(deactivate.data.isActive, false);
    const hiddenPublic = await jsonRequest(baseUrl, "GET", "/settings/public");
    assert.strictEqual(hiddenPublic.data.paymentQrActive, false);
    assert.strictEqual(hiddenPublic.data.paymentQrUrl, null);

    const reactivate = await uploadQr(baseUrl, adminToken, { isActive: true });
    assert.strictEqual(reactivate.status, 200);
    assert.strictEqual(reactivate.data.isActive, true);
    console.log("✅ 2. Admin replaced, deactivated, and reactivated QR code");

    // 4. Player sees active QR code
    const activePublic = await jsonRequest(baseUrl, "GET", "/settings/public");
    assert.strictEqual(activePublic.status, 200);
    assert.strictEqual(activePublic.data.paymentQrActive, true);
    assert.strictEqual(activePublic.data.paymentQrUrl, upload2.data.qrImageUrl);
    assert.strictEqual(activePublic.data.depositInstructions, "Scan via PhonePe and enter 12-digit UTR.");
    console.log("✅ 4. Player sees active QR code and instructions");

    // 6. UTR is compulsory & amount validation
    const missingUtr = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p1Token, {
      amount: 250,
    });
    assert.strictEqual(missingUtr.status, 400, "Missing UTR rejected");

    const shortUtr = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p1Token, {
      amount: 250,
      utr: "123",
    });
    assert.strictEqual(shortUtr.status, 400, "Short UTR rejected");

    const badAmount = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p1Token, {
      amount: "abc",
      utr: "412345678901",
    });
    assert.strictEqual(badAmount.status, 400, "Non-numeric amount rejected with 400");
    console.log("✅ 6. Compulsory UTR and invalid amount validation enforced");

    // 5. Player can submit amount and UTR (wallet NOT auto-credited)
    const dep1 = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p1Token, {
      amount: 300,
      utr: "412345678901",
    });
    assert.strictEqual(dep1.status, 201);
    assert.strictEqual(dep1.data.transaction.status, "pending");
    assert.strictEqual(dep1.data.transaction.amount, 300);
    assert.strictEqual(dep1.data.transaction.utr, "412345678901");
    assert.strictEqual(String(dep1.data.transaction.userId), String(player1._id));
    assert.ok(dep1.data.transaction.createdAt);

    const p1BeforeApproval = await User.findById(player1._id);
    assert.strictEqual(p1BeforeApproval.walletBalance, 0, "Wallet must NOT be auto-credited on submission");
    console.log("✅ 5. Deposit request saved as PENDING without auto-crediting wallet");

    // 7. Duplicate UTR is rejected
    const dupUtr1 = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p1Token, {
      amount: 300,
      utr: " 412345678901 ",
    });
    assert.strictEqual(dupUtr1.status, 400, "Duplicate pending UTR rejected");

    const dupUtrOtherPlayer = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p2Token, {
      amount: 300,
      utr: "412345678901",
    });
    assert.strictEqual(dupUtrOtherPlayer.status, 400, "Duplicate UTR across players rejected");
    console.log("✅ 7. Duplicate UTR rejected");

    // 8. Payment request appears in AdminPanel
    const adminDepositsNonAdmin = await jsonRequest(baseUrl, "GET", "/admin/deposits?status=pending", p1Token);
    assert.strictEqual(adminDepositsNonAdmin.status, 403, "Non-admin cannot view admin deposits");

    const adminDeposits = await jsonRequest(baseUrl, "GET", "/admin/deposits?status=pending", adminToken);
    assert.strictEqual(adminDeposits.status, 200);
    assert.strictEqual(adminDeposits.data.length, 1);
    assert.strictEqual(adminDeposits.data[0].name, "PlayerOne");
    assert.strictEqual(adminDeposits.data[0].phone, "9000011111");
    assert.strictEqual(adminDeposits.data[0].amount, 300);
    assert.strictEqual(adminDeposits.data[0].utr, "412345678901");
    assert.strictEqual(adminDeposits.data[0].status, "pending");
    console.log("✅ 8. Payment request appears in AdminPanel with player details, amount & UTR");

    // 9 & 10 & 13. Admin approves payment (also check non-admin blocked & frontend amount ignored & concurrent approvals)
    const nonAdminApprove = await jsonRequest(
      baseUrl,
      "PATCH",
      `/admin/deposits/${dep1.data.transaction._id}/approve`,
      p1Token,
      { amount: 999999 }
    );
    assert.strictEqual(nonAdminApprove.status, 403, "Non-admin cannot approve deposit");

    // Concurrent approval race: two simultaneous approve calls (with tampered body amount ignored)
    const [appA, appB] = await Promise.all([
      jsonRequest(baseUrl, "PATCH", `/admin/deposits/${dep1.data.transaction._id}/approve`, adminToken, { amount: 999999 }),
      jsonRequest(baseUrl, "PATCH", `/admin/deposits/${dep1.data.transaction._id}/approve`, adminToken, { amount: 999999 }),
    ]);
    const appStatuses = [appA.status, appB.status].sort();
    assert.strictEqual(appStatuses[0], 200, "Exactly one approval succeeds");
    assert.ok([400, 409].includes(appStatuses[1]), "Second concurrent approval is rejected");

    // Sequential repeat approval also rejected
    const repeatApp = await jsonRequest(
      baseUrl,
      "PATCH",
      `/admin/deposits/${dep1.data.transaction._id}/approve`,
      adminToken
    );
    assert.strictEqual(repeatApp.status, 400, "Repeated sequential approval rejected");

    const p1AfterApproval = await User.findById(player1._id);
    assert.strictEqual(p1AfterApproval.walletBalance, 300, "Wallet credited ₹300 exactly once (tampered body ignored)");

    const approvedTx = await Transaction.findById(dep1.data.transaction._id);
    assert.strictEqual(approvedTx.status, "approved");
    assert.strictEqual(approvedTx.prevBalance, 0);
    assert.strictEqual(approvedTx.newBalance, 300);
    console.log("✅ 9, 10 & 13. Admin approved payment; wallet credited once; repeated/concurrent approvals blocked");

    // 11 & 12. Admin can reject payment; rejected payment does not credit wallet
    const dep2 = await jsonRequest(baseUrl, "POST", "/wallet/deposit-request", p1Token, {
      amount: 500,
      utr: "412345678902",
    });
    assert.strictEqual(dep2.status, 201);

    const rejectRes = await jsonRequest(
      baseUrl,
      "PATCH",
      `/admin/deposits/${dep2.data.transaction._id}/reject`,
      adminToken,
      { reason: "UTR not found in PhonePe statement" }
    );
    assert.strictEqual(rejectRes.status, 200);

    const p1AfterReject = await User.findById(player1._id);
    assert.strictEqual(p1AfterReject.walletBalance, 300, "Rejected deposit must not credit wallet");
    const rejectedTx = await Transaction.findById(dep2.data.transaction._id);
    assert.strictEqual(rejectedTx.status, "rejected");
    assert.strictEqual(rejectedTx.rejectionReason, "UTR not found in PhonePe statement");

    // Approving an already rejected deposit must fail
    const approveRejected = await jsonRequest(
      baseUrl,
      "PATCH",
      `/admin/deposits/${dep2.data.transaction._id}/approve`,
      adminToken
    );
    assert.strictEqual(approveRejected.status, 400);
    console.log("✅ 11 & 12. Admin rejected payment; wallet not credited");

    // 14. Existing withdrawal functionality still works
    const wdReq = await jsonRequest(baseUrl, "POST", "/wallet/withdraw-request", p2Token, {
      amount: 200,
    });
    assert.strictEqual(wdReq.status, 201);
    assert.strictEqual(wdReq.data.transaction.status, "pending");

    const wdApprove = await jsonRequest(
      baseUrl,
      "PATCH",
      `/admin/withdrawals/${wdReq.data.transaction._id}/approve`,
      adminToken
    );
    assert.strictEqual(wdApprove.status, 200);
    assert.strictEqual((await User.findById(player2._id)).walletBalance, 300);

    const wdPaid = await jsonRequest(
      baseUrl,
      "PATCH",
      `/admin/withdrawals/${wdReq.data.transaction._id}/paid`,
      adminToken,
      { payoutUtr: "PAYOUT987654" }
    );
    assert.strictEqual(wdPaid.status, 200);
    assert.strictEqual((await Transaction.findById(wdReq.data.transaction._id)).status, "paid");
    console.log("✅ 14. Existing withdrawal request, approve, and mark-paid flow preserved");

    // 15. User can edit their UPI ID from dashboard/profile panel
    const badUpiEdit = await jsonRequest(baseUrl, "PATCH", "/auth/upi", p1Token, {
      upiId: "invalid-upi",
    });
    assert.strictEqual(badUpiEdit.status, 400, "Invalid UPI format rejected");

    const goodUpiEdit = await jsonRequest(baseUrl, "PATCH", "/auth/upi", p1Token, {
      upiId: "player1.new@ybl",
    });
    assert.strictEqual(goodUpiEdit.status, 200);
    assert.strictEqual(goodUpiEdit.data.upiId, "player1.new@ybl");

    const meAfterUpi = await jsonRequest(baseUrl, "GET", "/auth/me", p1Token);
    assert.strictEqual(meAfterUpi.status, 200);
    assert.strictEqual(meAfterUpi.data.upiId, "player1.new@ybl");
    console.log("✅ 15. User can update their UPI ID via PATCH /api/auth/upi");

    console.log("\n🎉 ALL QR PAYMENT & USER UPI TESTS PASSED!");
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
