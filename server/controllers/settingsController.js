const PlatformSettings = require("../models/PlatformSettings");

// GET /api/settings/public — public settings (QR code, instructions, depositsEnabled, minWithdrawal)
const getPublicSettings = async (req, res) => {
  try {
    const keys = [
      "upiId",
      "depositInstructions",
      "depositsEnabled",
      "minWithdrawal",
      "paymentQrUrl",
      "paymentQrActive",
    ];
    const settings = await PlatformSettings.find({ key: { $in: keys } });
    const result = {};
    settings.forEach((s) => { result[s.key] = s.value; });

    const isQrActive = Boolean(result.paymentQrActive && result.paymentQrUrl);
    result.paymentQrActive = isQrActive;
    result.paymentQrUrl = isQrActive ? result.paymentQrUrl : null;

    res.json(result);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

module.exports = { getPublicSettings };
