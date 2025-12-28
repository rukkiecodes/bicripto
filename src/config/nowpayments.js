// ============================================
// FILE: src/config/paystack.js
// PURPOSE: Paystack API configuration and helpers
// ============================================

const axios = require("axios");

/**
 * Paystack API Base URL
 */
const PAYSTACK_BASE_URL = "https://api.paystack.co";

/**
 * Paystack API Client with pre-configured headers
 */
const paystackClient = axios.create({
  baseURL: PAYSTACK_BASE_URL,
  headers: {
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    "Content-Type": "application/json",
  },
  timeout: 30000, // 30 seconds timeout
});

/**
 * Initialize a Paystack transaction
 * @param {string} email - Customer email
 * @param {number} amount - Amount in kobo (NGN smallest unit)
 * @param {string} reference - Unique payment reference
 * @param {string} callbackUrl - URL to redirect after payment
 * @returns {Promise<object>} Paystack transaction data
 */
const initializeTransaction = async (email, amount, reference, callbackUrl) => {
  try {
    const response = await paystackClient.post("/transaction/initialize", {
      email,
      amount: Math.round(amount * 100), // Convert to kobo (smallest unit)
      reference,
      callback_url: callbackUrl,
      metadata: {
        custom_fields: [
          {
            display_name: "Payment Reference",
            variable_name: "payment_reference",
            value: reference,
          },
        ],
      },
    });

    console.log("✅ Paystack transaction initialized:", reference);
    return response.data;
  } catch (error) {
    console.error(
      "❌ Paystack initialization error:",
      error.response?.data || error.message
    );
    throw new Error(
      error.response?.data?.message ||
        "Failed to initialize Paystack transaction"
    );
  }
};

/**
 * Verify a Paystack transaction
 * @param {string} reference - Payment reference to verify
 * @returns {Promise<object>} Verification data
 */
const verifyTransaction = async (reference) => {
  try {
    const response = await paystackClient.get(
      `/transaction/verify/${reference}`
    );

    console.log("✅ Paystack transaction verified:", reference);
    return response.data;
  } catch (error) {
    console.error(
      "❌ Paystack verification error:",
      error.response?.data || error.message
    );
    throw new Error(
      error.response?.data?.message || "Failed to verify Paystack transaction"
    );
  }
};

/**
 * Verify Paystack webhook signature
 * @param {string} signature - Signature from webhook header
 * @param {object} payload - Webhook payload
 * @returns {boolean} True if signature is valid
 */
const verifyWebhookSignature = (signature, payload) => {
  const crypto = require("crypto");

  const hash = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(JSON.stringify(payload))
    .digest("hex");

  return hash === signature;
};

module.exports = {
  paystackClient,
  initializeTransaction,
  verifyTransaction,
  verifyWebhookSignature,
};
