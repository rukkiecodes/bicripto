// ============================================
// FILE: src/routes/payments.js
// PURPOSE: Payment API routes (initialize & status)
// ============================================

const express = require("express");
const router = express.Router();
const Payment = require("../models/Payment");
const { initializeTransaction } = require("../config/paystack");
const {
  getPaymentLink,
  hasPaymentLink,
  getAvailableAmounts,
} = require("../config/nowpayments");
const {
  generatePaymentReference,
  generatePaystackReference,
  generateNowPaymentsOrderId,
} = require("../utils/reference");
const {
  convertUSDtoNGN,
  isValidDepositAmount,
  getMinimumDeposit,
  getPaymentSummary,
} = require("../utils/currency");

// ============================================
// ROUTE: Initialize Payment
// POST /payments/init
// ============================================
router.post("/init", async (req, res) => {
  try {
    const { amountUSD, method, email } = req.body;

    // ====================================
    // 1. VALIDATE INPUT
    // ====================================
    if (!amountUSD || !method) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields: amountUSD and method are required",
      });
    }

    // Validate method
    if (!["crypto", "paystack"].includes(method)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment method. Use "crypto" or "paystack"',
      });
    }

    // Validate amount is a number
    const amount = parseFloat(amountUSD);
    if (isNaN(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid amount. Amount must be a positive number",
      });
    }

    // ====================================
    // 2. CHECK MINIMUM DEPOSIT
    // ====================================
    if (!isValidDepositAmount(amount)) {
      const minDeposit = getMinimumDeposit();
      return res.status(400).json({
        success: false,
        message: `Minimum deposit is $${minDeposit}`,
        minimumDeposit: minDeposit,
      });
    }

    // ====================================
    // 3. CRYPTO PAYMENT FLOW
    // ====================================
    if (method === "crypto") {
      // Check if we have a payment link for this amount
      if (!hasPaymentLink(amount)) {
        const availableAmounts = getAvailableAmounts();
        return res.status(400).json({
          success: false,
          message: `No crypto payment link available for $${amount}`,
          availableAmounts,
          hint: `Available amounts: $${availableAmounts.join(", $")}`,
        });
      }

      // Generate references
      const paymentReference = generatePaymentReference();
      const nowOrderId = generateNowPaymentsOrderId();

      // Get payment link
      const paymentLink = getPaymentLink(amount);

      // Create payment record
      const payment = new Payment({
        reference: paymentReference,
        amountUSD: amount,
        method: "crypto",
        provider: "nowpayments",
        status: "pending",
        nowPaymentId: nowOrderId,
        email: email || null,
      });

      await payment.save();

      console.log(`✅ Crypto payment initialized: ${paymentReference}`);

      return res.status(200).json({
        success: true,
        message: "Crypto payment initialized successfully",
        paymentReference,
        redirectUrl: paymentLink,
        method: "crypto",
        amountUSD: amount,
      });
    }

    // ====================================
    // 4. PAYSTACK PAYMENT FLOW
    // ====================================
    if (method === "paystack") {
      // Validate email for Paystack
      if (!email) {
        return res.status(400).json({
          success: false,
          message: "Email is required for Paystack payments",
        });
      }

      // Convert USD to NGN
      const amountNGN = convertUSDtoNGN(amount);

      // Generate references
      const paymentReference = generatePaymentReference();
      const paystackRef = generatePaystackReference();

      // Initialize Paystack transaction
      const callbackUrl = `${process.env.BASE_URL}/payment/callback`;
      const paystackResponse = await initializeTransaction(
        email,
        amountNGN,
        paystackRef,
        callbackUrl
      );

      // Check if Paystack initialization was successful
      if (!paystackResponse.status) {
        throw new Error("Paystack initialization failed");
      }

      // Create payment record
      const payment = new Payment({
        reference: paymentReference,
        amountUSD: amount,
        amountNGN: amountNGN,
        method: "paystack",
        provider: "paystack",
        status: "pending",
        paystackReference: paystackRef,
        email: email,
      });

      await payment.save();

      console.log(`✅ Paystack payment initialized: ${paymentReference}`);

      return res.status(200).json({
        success: true,
        message: "Paystack payment initialized successfully",
        paymentReference,
        redirectUrl: paystackResponse.data.authorization_url,
        method: "paystack",
        amountUSD: amount,
        amountNGN: amountNGN,
      });
    }
  } catch (error) {
    console.error("❌ Payment initialization error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to initialize payment",
      error: error.message,
    });
  }
});

// ============================================
// ROUTE: Get Payment Status
// GET /payments/:reference
// ============================================
router.get("/:reference", async (req, res) => {
  try {
    const { reference } = req.params;

    // Validate reference
    if (!reference) {
      return res.status(400).json({
        success: false,
        message: "Payment reference is required",
      });
    }

    // Find payment
    const payment = await Payment.findByReference(reference);

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found",
      });
    }

    // Return payment details
    return res.status(200).json({
      success: true,
      payment: {
        reference: payment.reference,
        status: payment.status,
        method: payment.method,
        provider: payment.provider,
        amountUSD: payment.amountUSD,
        amountNGN: payment.amountNGN,
        createdAt: payment.createdAt,
        paidAt: payment.paidAt,
      },
    });
  } catch (error) {
    console.error("❌ Get payment status error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve payment status",
      error: error.message,
    });
  }
});

// ============================================
// ROUTE: Get Payment Summary
// POST /payments/summary
// ============================================
router.post("/summary", async (req, res) => {
  try {
    const { amountUSD } = req.body;

    if (!amountUSD) {
      return res.status(400).json({
        success: false,
        message: "amountUSD is required",
      });
    }

    const amount = parseFloat(amountUSD);
    if (isNaN(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid amount",
      });
    }

    const summary = getPaymentSummary(amount);

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    console.error("❌ Get payment summary error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to generate payment summary",
      error: error.message,
    });
  }
});

module.exports = router;
