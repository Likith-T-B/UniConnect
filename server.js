require("dotenv").config();

const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const apiRoutes = require("./routes");

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  "mongodb://127.0.0.1:27017/uniconnect";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("ERROR: Add a JWT_SECRET of at least 32 characters to .env");
  process.exit(1);
}

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Allow the VS Code Live Server frontend (port 5500) to call this API.
app.use((req, res, next) => {
  const allowedOrigins = new Set([
    "http://127.0.0.1:5500",
    "http://localhost:5500"
  ]);
  const origin = req.headers.origin;

  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use("/api", apiRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ message: `API route not found: ${req.method} ${req.originalUrl}` });
});

// Also allow running the whole app from http://localhost:5000.
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});
app.get("/app.js", (req, res) => {
  res.sendFile(path.join(__dirname, "app.js"));
});

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);

  if (err.name === "ValidationError" || err.name === "CastError" || err instanceof SyntaxError) {
    return res.status(400).json({ message: "Invalid request data", details: err.message });
  }
  if (err.code === 11000) {
    const message = err.keyPattern?.email
      ? "Email is already registered"
      : "You have already applied to this opportunity";
    return res.status(409).json({ message });
  }
  res.status(err.status || 500).json({
    message: err.status && err.status < 500 ? err.message : "Internal server error"
  });
});

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("MongoDB connected successfully");
    app.listen(PORT, () => {
      console.log(`UniConnect running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
}

startServer();
