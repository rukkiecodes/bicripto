// ============================================
// FILE: src/utils/reference.js
// PURPOSE: Generate unique payment references
// ============================================

const crypto = require("crypto");

/**
 * Generate a unique payment reference
 * Format: PAY_TIMESTAMP_RANDOM
 * Example: PAY_1703768400000_A3F9B2C1
 * @returns {string} Unique payment reference
 */
const generatePaymentReference = () => {
  const timestamp = Date.now();
  const randomString = crypto.randomBytes(4).toString("hex").toUpperCase();

  return `PAY_${timestamp}_${randomString}`;
};

/**
 * Generate a unique Paystack reference
 * Format: PSK_TIMESTAMP_RANDOM
 * Example: PSK_1703768400000_D4E8F1A2
 * @returns {string} Unique Paystack reference
 */
const generatePaystackReference = () => {
  const timestamp = Date.now();
  const randomString = crypto.randomBytes(4).toString("hex").toUpperCase();

  return `PSK_${timestamp}_${randomString}`;
};

/**
 * Generate a unique NOWPayments order ID
 * Format: NOW_TIMESTAMP_RANDOM
 * Example: NOW_1703768400000_B7C3E9F4
 * @returns {string} Unique NOWPayments order ID
 */
const generateNowPaymentsOrderId = () => {
  const timestamp = Date.now();
  const randomString = crypto.randomBytes(4).toString("hex").toUpperCase();

  return `NOW_${timestamp}_${randomString}`;
};

/**
 * Validate payment reference format
 * @param {string} reference - Reference to validate
 * @returns {boolean} True if format is valid
 */
const isValidPaymentReference = (reference) => {
  if (!reference || typeof reference !== "string") {
    return false;
  }

  // Check if it matches PAY_*, PSK_*, or NOW_* format
  const validPrefixes = ["PAY_", "PSK_", "NOW_"];
  const hasValidPrefix = validPrefixes.some((prefix) =>
    reference.startsWith(prefix)
  );

  if (!hasValidPrefix) {
    return false;
  }

  // Check if it has the correct structure (PREFIX_TIMESTAMP_RANDOM)
  const parts = reference.split("_");
  return parts.length === 3 && !isNaN(parts[1]) && parts[2].length === 8;
};

/**
 * Extract timestamp from payment reference
 * @param {string} reference - Payment reference
 * @returns {number|null} Timestamp or null if invalid
 */
const extractTimestamp = (reference) => {
  if (!isValidPaymentReference(reference)) {
    return null;
  }

  const parts = reference.split("_");
  return parseInt(parts[1], 10);
};

/**
 * Get payment reference type
 * @param {string} reference - Payment reference
 * @returns {string|null} 'payment', 'paystack', 'nowpayments', or null
 */
const getReferenceType = (reference) => {
  if (!reference || typeof reference !== "string") {
    return null;
  }

  if (reference.startsWith("PAY_")) {
    return "payment";
  } else if (reference.startsWith("PSK_")) {
    return "paystack";
  } else if (reference.startsWith("NOW_")) {
    return "nowpayments";
  }

  return null;
};

/**
 * Generate a short reference for display (last 8 characters)
 * @param {string} reference - Full payment reference
 * @returns {string} Short reference
 */
const getShortReference = (reference) => {
  if (!reference || typeof reference !== "string") {
    return "";
  }

  return reference.slice(-8);
};

module.exports = {
  generatePaymentReference,
  generatePaystackReference,
  generateNowPaymentsOrderId,
  isValidPaymentReference,
  extractTimestamp,
  getReferenceType,
  getShortReference,
};
