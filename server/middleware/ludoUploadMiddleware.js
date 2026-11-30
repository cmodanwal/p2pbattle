const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const cloudinary = require("../config/cloudinary");

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png"]);
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const hasCloudinaryConfig =
  Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
  Boolean(process.env.CLOUDINARY_API_KEY) &&
  Boolean(process.env.CLOUDINARY_API_SECRET);

let storage;
if (hasCloudinaryConfig) {
  storage = new CloudinaryStorage({
    cloudinary,
    params: {
      folder: "ludo-results",
      allowed_formats: ["jpg", "jpeg", "png"],
      transformation: [{ width: 1400, crop: "limit" }],
    },
  });
} else {
  const uploadDir = path.join(__dirname, "..", "uploads", "ludo-results");
  fs.mkdirSync(uploadDir, { recursive: true });
  storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || ".png").toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : ".png";
      cb(null, `ludo-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`);
    },
  });
}

const fileFilter = (req, file, cb) => {
  const mime = (file.mimetype || "").toLowerCase();
  const ext = path.extname(file.originalname || "").toLowerCase();

  if (ALLOWED_MIME_TYPES.has(mime) && (!ext || ALLOWED_EXTENSIONS.has(ext))) {
    return cb(null, true);
  }
  const err = new Error("Only JPG, JPEG, and PNG image files are allowed.");
  err.statusCode = 400;
  return cb(err, false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

const handleLudoScreenshotUpload = (req, res, next) => {
  upload.single("screenshot")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "Screenshot must be 5 MB or smaller." });
    }
    return res.status(err.statusCode || 400).json({
      message: err.message || "Invalid screenshot upload.",
    });
  });
};

module.exports = { handleLudoScreenshotUpload, MAX_FILE_SIZE_BYTES };
