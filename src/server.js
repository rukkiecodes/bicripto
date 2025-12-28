// ============================================
// FILE: src/server.js
// PURPOSE: Main Express server entry point
// ============================================

require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const connectDB = require("./config/mongo");

// ============================================
// IMPORT ROUTES
// ============================================
const paymentRoutes = require("./routes/payments");
const paystackWebhook = require("./webhooks/paystack");
const nowpaymentsWebhook = require("./webhooks/nowpayments");

// ============================================
// INITIALIZE EXPRESS APP
// ============================================
const app = express();
const PORT = process.env.PORT || 5000;

// ============================================
// CONNECT TO MONGODB
// ============================================
connectDB();

// ============================================
// MIDDLEWARE
// ============================================

// CORS - Allow cross-origin requests
app.use(
  cors({
    origin: "*", // In production, specify your frontend domain
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-paystack-signature",
      "x-nowpayments-sig",
    ],
  })
);

// Body parser for JSON
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`📥 ${req.method} ${req.path} - ${new Date().toISOString()}`);
  next();
});

// ============================================
// HEALTH CHECK ROUTE
// ============================================
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Payment Backend API is running",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    endpoints: {
      health: "GET /",
      initPayment: "POST /payments/init",
      paymentStatus: "GET /payments/:reference",
      paymentSummary: "POST /payments/summary",
      paystackWebhook: "POST /webhooks/paystack",
      paystackCallback: "GET /webhooks/paystack/callback",
      nowpaymentsWebhook: "POST /webhooks/nowpayments",
      nowpaymentsCallback: "GET /webhooks/nowpayments/callback",
    },
  });
});

// ============================================
// API ROUTES
// ============================================

// Payment routes
app.use("/payments", paymentRoutes);

// Webhook routes
app.use("/webhooks/paystack", paystackWebhook);
app.use("/webhooks/nowpayments", nowpaymentsWebhook);

// ============================================
// 404 HANDLER - Route not found
// ============================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.path,
    method: req.method,
  });
});

// ============================================
// GLOBAL ERROR HANDLER
// ============================================
app.use((err, req, res, next) => {
  console.error("❌ Global error handler:", err.message);
  console.error("Stack trace:", err.stack);

  // Don't expose internal errors in production
  const errorMessage =
    process.env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message;

  res.status(err.status || 500).json({
    success: false,
    message: errorMessage,
    ...(process.env.NODE_ENV !== "production" && { stack: err.stack }),
  });
});

// ============================================
// START SERVER
// ============================================
app.listen(PORT, () => {
  console.log("");
  console.log("═══════════════════════════════════════════════════════");
  console.log("🚀 PAYMENT BACKEND SERVER STARTED");
  console.log("═══════════════════════════════════════════════════════");
  console.log(`📡 Server running on: http://localhost:${PORT}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(
    `💳 Paystack: ${
      process.env.PAYSTACK_SECRET_KEY ? "✅ Configured" : "❌ Not configured"
    }`
  );
  console.log(
    `🔐 NOWPayments: ${
      process.env.NOW_PAY_API_KEY ? "✅ Configured" : "❌ Not configured"
    }`
  );
  console.log(
    `💾 MongoDB: ${
      process.env.MONGO_URI ? "✅ Connected" : "❌ Not configured"
    }`
  );
  console.log("═══════════════════════════════════════════════════════");
  console.log("");
  console.log("📋 Available Endpoints:");
  console.log("   POST   /payments/init");
  console.log("   GET    /payments/:reference");
  console.log("   POST   /payments/summary");
  console.log("   POST   /webhooks/paystack");
  console.log("   GET    /webhooks/paystack/callback");
  console.log("   POST   /webhooks/nowpayments");
  console.log("   GET    /webhooks/nowpayments/callback");
  console.log("");
  console.log("💡 Tip: Use Postman or curl to test the API");
  console.log("═══════════════════════════════════════════════════════");
  console.log("");
});

// ============================================
// GRACEFUL SHUTDOWN
// ============================================
process.on("SIGTERM", () => {
  console.log("");
  console.log("⚠️  SIGTERM signal received: closing HTTP server");
  server.close(() => {
    console.log("✅ HTTP server closed");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("");
  console.log("⚠️  SIGINT signal received: closing HTTP server");
  process.exit(0);
});

module.exports = app;
