const multer = require("multer");
const path = require("path");
const cloudinary = require("../config/cloudinary");

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_QR_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const hasCloudinaryConfig =
  Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
  Boolean(process.env.CLOUDINARY_API_KEY) &&
  Boolean(process.env.CLOUDINARY_API_SECRET);

// Memory storage avoids writing temporary local files on ephemeral hosts
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_QR_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || "").toLowerCase();
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ALLOWED_MIME_TYPES.has(mime) && (!ext || ALLOWED_EXTENSIONS.has(ext))) {
      return cb(null, true);
    }
    const err = new Error("Only JPG, JPEG, PNG, or WEBP QR images are allowed.");
    err.statusCode = 400;
    return cb(err, false);
  },
});

const handleQrUpload = (req, res, next) => {
  upload.single("qrImage")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "QR code image must be 2 MB or smaller." });
    }
    return res.status(err.statusCode || 400).json({
      message: err.message || "Invalid QR image upload.",
    });
  });
};

/**
 * Persists a QR image buffer either to Cloudinary (when configured) or as a
 * persistent Base64 Data URI in MongoDB PlatformSettings (zero local disk storage).
 */
async function persistQrImage(file) {
  if (!file || !file.buffer) return null;

  if (hasCloudinaryConfig) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "payment-qr",
          allowed_formats: ["jpg", "jpeg", "png", "webp"],
          transformation: [{ width: 800, crop: "limit" }],
        },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      stream.end(file.buffer);
    });
    return { url: result.secure_url, storageType: "cloudinary" };
  }

  const base64 = file.buffer.toString("base64");
  const mime = file.mimetype || "image/png";
  return {
    url: `data:${mime};base64,${base64}`,
    storageType: "mongodb-data-uri",
  };
}

module.exports = { handleQrUpload, persistQrImage };
