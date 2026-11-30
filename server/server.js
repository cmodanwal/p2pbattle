require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
let rateLimit, helmet;
try { rateLimit = require("express-rate-limit"); } catch(e) { rateLimit = null; }
try { helmet = require("helmet"); } catch(e) { helmet = null; }

const app = express();
const PORT = process.env.PORT || 5001;

// ─── Security Middleware ──────────────────────────────────────────────────────
if (helmet) app.use(helmet());
const allowedOrigins = [
  "http://localhost:5173",
  process.env.CLIENT_URL
].filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));

// ─── Body Parsers ─────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ─── Rate Limiting ────────────────────────────────────────────────────────────
let loginLimiter = (req, res, next) => next();
let globalLimiter = (req, res, next) => next();
if (rateLimit) {
  loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { message: "Too many login attempts. Please try again after 15 minutes." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  globalLimiter = rateLimit({ windowMs: 60 * 1000, max: 200 });
}
app.use(globalLimiter);

const { startLudoExpirationWorker } = require("./workers/ludoExpirationWorker");

// ─── Database ─────────────────────────────────────────────────────────────────
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log("✅ MongoDB connected");
    startLudoExpirationWorker();
  } catch (err) {
    console.error("MongoDB connection error:", err.message);
    try {
      console.log("Attempting in-memory MongoDB fallback...");
      const { MongoMemoryServer } = require("mongodb-memory-server");
      const mongod = await MongoMemoryServer.create();
      const uri = mongod.getUri();
      await mongoose.connect(uri);
      console.log("✅ Connected to in-memory MongoDB at:", uri);
      startLudoExpirationWorker();
    } catch (fallbackErr) {
      console.error("Fallback failed:", fallbackErr);
      process.exit(1);
    }
  }
};

connectDB();

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use("/api/auth/login", loginLimiter);
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/wallet", require("./routes/walletRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));
app.use("/api/matches", require("./routes/matchRoutes"));
app.use("/api/ludo", require("./routes/ludoRoutes"));
app.use("/api/settings", require("./routes/settingsRoutes"));

// app.get("/api/health", (req, res) => {
//   res.json({ status: "ok", message: "Server is healthy", timestamp: new Date().toISOString() });
// });

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "P2P Tournament API is running 🚀"
  });
});

app.get("/health", (req, res) => {
  res.status(200).send("OK");
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ message: "Internal server error" });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
