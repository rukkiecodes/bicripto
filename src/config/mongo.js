// ============================================
// FILE: src/config/mongo.js
// PURPOSE: MongoDB connection configuration
// ============================================

const mongoose = require("mongoose");

/**
 * Connect to MongoDB using Mongoose
 * Handles connection errors and retry logic
 */
const connectDB = async () => {
  try {
    // MongoDB connection options for production stability
    // Note: useNewUrlParser and useUnifiedTopology are deprecated in Mongoose 6+
    const options = {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
    };

    // Connect to MongoDB
    const conn = await mongoose.connect(process.env.MONGO_URI, options);

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📊 Database: ${conn.connection.name}`);

    // Handle connection events
    mongoose.connection.on("error", (err) => {
      console.error("❌ MongoDB connection error:", err);
    });

    mongoose.connection.on("disconnected", () => {
      console.warn("⚠️  MongoDB disconnected. Attempting to reconnect...");
    });

    mongoose.connection.on("reconnected", () => {
      console.log("✅ MongoDB reconnected successfully");
    });

    // Graceful shutdown
    process.on("SIGINT", async () => {
      await mongoose.connection.close();
      console.log("🔌 MongoDB connection closed through app termination");
      process.exit(0);
    });
  } catch (error) {
    console.error("❌ MongoDB Connection Error:", error.message);
    console.error("🔍 Check your MONGO_URI in .env file");

    // Additional debugging info
    if (error.message.includes("ENOTFOUND")) {
      console.error("💡 DNS Error: Cannot resolve MongoDB hostname");
      console.error(
        "💡 Check your internet connection or MongoDB Atlas whitelist"
      );
    }

    if (error.message.includes("authentication failed")) {
      console.error(
        "💡 Authentication Error: Check username/password in MONGO_URI"
      );
    }

    process.exit(1); // Exit with failure
  }
};

module.exports = connectDB;
