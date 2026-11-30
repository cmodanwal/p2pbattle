const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { handleLudoScreenshotUpload } = require("../middleware/ludoUploadMiddleware");
const {
  getLudoMatches,
  createLudoMatch,
  joinLudoMatch,
  cancelLudoMatch,
  submitLudoRoom,
  getLudoRoom,
  submitLudoResult,
} = require("../controllers/ludoController");

router.get("/matches", protect, getLudoMatches);
router.post("/matches", protect, createLudoMatch);
router.post("/matches/:id/join", protect, joinLudoMatch);
router.post("/matches/:id/cancel", protect, cancelLudoMatch);
router.post("/matches/:id/room", protect, submitLudoRoom);
router.get("/matches/:id/room", protect, getLudoRoom);
router.post("/matches/:id/result", protect, handleLudoScreenshotUpload, submitLudoResult);

module.exports = router;
