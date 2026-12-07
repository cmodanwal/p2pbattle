const PlatformSettings = require("../models/PlatformSettings");
const AdminActivityLog = require("../models/AdminActivityLog");
const { persistQrImage } = require("../middleware/qrUploadMiddleware");

async function upsertSetting(key, value, description, adminId) {
  return PlatformSettings.findOneAndUpdate(
    { key },
    { $set: { key, value, description, updatedBy: adminId } },
    { upsert: true, new: true }
  );
}

// GET /api/admin/payment-qr
const getPaymentQr = async (req, res) => {
  try {
    const docs = await PlatformSettings.find({
      key: { $in: ["paymentQrUrl", "paymentQrActive", "depositInstructions", "paymentQrStorage"] },
    }).populate("updatedBy", "name");

    const map = {};
    let updatedAt = null;
    docs.forEach((d) => {
      map[d.key] = d.value;
      if (!updatedAt || (d.updatedAt && d.updatedAt > updatedAt)) {
        updatedAt = d.updatedAt;
      }
    });

    res.json({
      qrImageUrl: map.paymentQrUrl || null,
      isActive: Boolean(map.paymentQrActive && map.paymentQrUrl),
      instructions: map.depositInstructions || "",
      storageType: map.paymentQrStorage || null,
      updatedAt,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

// PUT /api/admin/payment-qr
const updatePaymentQr = async (req, res) => {
  try {
    const [existingUrlDoc, existingStorageDoc] = await Promise.all([
      PlatformSettings.findOne({ key: "paymentQrUrl" }),
      PlatformSettings.findOne({ key: "paymentQrStorage" }),
    ]);
    let qrImageUrl = existingUrlDoc?.value || null;
    let storageType = existingStorageDoc?.value || null;

    if (req.file) {
      const persisted = await persistQrImage(req.file);
      qrImageUrl = persisted.url;
      storageType = persisted.storageType;
      await upsertSetting(
        "paymentQrUrl",
        qrImageUrl,
        "Active PhonePe/UPI payment QR code image",
        req.user._id
      );
      await upsertSetting(
        "paymentQrStorage",
        storageType,
        "Storage backend used for payment QR image",
        req.user._id
      );
    }

    let isActive;
    if (req.body.isActive !== undefined) {
      isActive = req.body.isActive === true || req.body.isActive === "true";
    } else {
      const existingActiveDoc = await PlatformSettings.findOne({ key: "paymentQrActive" });
      isActive = req.file ? true : Boolean(existingActiveDoc?.value);
    }

    if (isActive && !qrImageUrl) {
      return res.status(400).json({
        message: "Please upload a QR code image before activating.",
      });
    }

    await upsertSetting(
      "paymentQrActive",
      isActive,
      "Whether payment QR code is active for player deposits",
      req.user._id
    );

    let instructions;
    if (req.body.instructions !== undefined) {
      instructions = String(req.body.instructions);
      await upsertSetting(
        "depositInstructions",
        instructions,
        "PhonePe QR payment instructions for players",
        req.user._id
      );
    } else {
      const instrDoc = await PlatformSettings.findOne({ key: "depositInstructions" });
      instructions = instrDoc?.value || "";
    }

    await AdminActivityLog.create({
      adminId: req.user._id,
      action: "UPDATE_PAYMENT_QR",
      targetType: "PlatformSettings",
      targetId: "paymentQr",
      details: { hasNewImage: Boolean(req.file), isActive, storageType },
      ip: req.ip,
    }).catch(() => {});

    return res.json({
      message: "Payment QR settings saved successfully.",
      qrImageUrl,
      isActive,
      instructions,
      storageType,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
};

module.exports = { getPaymentQr, updatePaymentQr };
