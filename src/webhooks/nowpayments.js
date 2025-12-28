// ============================================
// FILE: src/webhooks/nowpayments.js
// PURPOSE: Handle NOWPayments IPN (Instant Payment Notification) webhooks
// ============================================

const express = require("express");
const router = express.Router();
const Payment = require("../models/Payment");
const {
  verifyIPNSignature,
  isPaymentFinished,
  shouldIgnoreStatus,
  isPaymentFailed,
} = require("../config/nowpayments");

// ============================================
// ROUTE: NOWPayments IPN Webhook Handler
// POST /webhooks/nowpayments
// ============================================
router.post("/", async (req, res) => {
  try {
    // ====================================
    // 1. VERIFY WEBHOOK SIGNATURE
    // ====================================
    const signature = req.headers["x-nowpayments-sig"];

    if (!signature) {
      console.error("❌ NOWPayments IPN: Missing signature header");
      return res.status(400).json({
        success: false,
        message: "Missing webhook signature",
      });
    }

    // Verify the IPN signature
    const isValid = verifyIPNSignature(signature, req.body);

    if (!isValid) {
      console.error("❌ NOWPayments IPN: Invalid signature");
      console.error("Payload:", JSON.stringify(req.body, null, 2));
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    console.log("✅ NOWPayments IPN signature verified");

    // ====================================
    // 2. PARSE WEBHOOK DATA
    // ====================================
    const {
      payment_id,
      payment_status,
      price_amount,
      price_currency,
      pay_amount,
      pay_currency,
      order_id,
      order_description,
      actually_paid,
      outcome_amount,
    } = req.body;

    console.log(`📨 NOWPayments IPN received`);
    console.log(`📋 Payment ID: ${payment_id}`);
    console.log(`📊 Status: ${payment_status}`);
    console.log(`💰 Amount: ${price_amount} ${price_currency}`);
    console.log(`🔗 Order ID: ${order_id}`);

    // ====================================
    // 3. VALIDATE REQUIRED FIELDS
    // ====================================
    if (!payment_id || !payment_status) {
      console.error("❌ NOWPayments IPN: Missing required fields");
      return res.status(400).json({
        success: false,
        message: "Invalid webhook data",
      });
    }

    // ====================================
    // 4. HANDLE PAYMENT STATUS
    // ====================================

    // Ignore certain statuses (waiting, confirming, partially_paid, expired)
    if (shouldIgnoreStatus(payment_status)) {
      console.log(`⏭️  Ignoring NOWPayments status: ${payment_status}`);
      return res.status(200).json({
        success: true,
        message: "Status ignored",
      });
    }

    // ====================================
    // 5. FIND PAYMENT RECORD
    // ====================================
    // Try to find by NOWPayments payment ID first
    let payment = await Payment.findByNowPaymentId(payment_id.toString());

    // If not found by payment ID, try order_id
    if (!payment && order_id) {
      payment = await Payment.findByNowPaymentId(order_id);
    }

    // If still not found, try to find by any crypto payment that's pending
    // This is a fallback in case the IPN arrives before we stored the payment_id
    if (!payment) {
      payment = await Payment.findOne({
        method: "crypto",
        provider: "nowpayments",
        status: "pending",
        amountUSD: parseFloat(price_amount),
      }).sort({ createdAt: -1 });

      if (payment) {
        console.log(
          `⚠️  Payment found by amount matching: ${payment.reference}`
        );
        // Update the payment with the actual NOWPayments payment ID
        payment.nowPaymentId = payment_id.toString();
        await payment.save();
      }
    }

    if (!payment) {
      console.error(
        `❌ Payment not found for NOWPayments payment_id: ${payment_id}`
      );
      // Return 200 to prevent NOWPayments from retrying
      return res.status(200).json({
        success: false,
        message: "Payment not found",
      });
    }

    // ====================================
    // 6. CHECK IDEMPOTENCY (Prevent Duplicate Processing)
    // ====================================
    if (payment.isAlreadyProcessed()) {
      console.log(`⚠️  Payment already processed: ${payment.reference}`);
      return res.status(200).json({
        success: true,
        message: "Payment already processed",
      });
    }

    // ====================================
    // 7. HANDLE SUCCESSFUL PAYMENT (finished)
    // ====================================
    if (isPaymentFinished(payment_status)) {
      // Verify amount matches (allow small variance for crypto)
      const expectedAmount = payment.amountUSD;
      const receivedAmount = parseFloat(price_amount);
      const amountVariance = Math.abs(expectedAmount - receivedAmount);
      const allowedVariance = 0.01; // Allow 1 cent variance

      if (amountVariance > allowedVariance) {
        console.error(`❌ Amount mismatch for ${payment.reference}`);
        console.error(
          `Expected: $${expectedAmount}, Received: $${receivedAmount}`
        );

        // Mark as failed due to amount mismatch
        await payment.markAsFailed();

        return res.status(200).json({
          success: false,
          message: "Amount mismatch",
        });
      }

      // Mark payment as paid
      await payment.markAsPaid();

      console.log(`✅ Crypto payment marked as paid: ${payment.reference}`);
      console.log(`💰 Amount: $${payment.amountUSD}`);
      console.log(`🪙 Paid with: ${pay_amount} ${pay_currency}`);

      return res.status(200).json({
        success: true,
        message: "Payment processed successfully",
        paymentReference: payment.reference,
      });
    }

    // ====================================
    // 8. HANDLE FAILED PAYMENT
    // ====================================
    if (isPaymentFailed(payment_status)) {
      await payment.markAsFailed();

      console.log(`❌ Crypto payment marked as failed: ${payment.reference}`);

      return res.status(200).json({
        success: true,
        message: "Payment marked as failed",
        paymentReference: payment.reference,
      });
    }

    // ====================================
    // 9. UNKNOWN STATUS
    // ====================================
    console.warn(`⚠️  Unknown NOWPayments status: ${payment_status}`);

    return res.status(200).json({
      success: true,
      message: "Unknown status received",
    });
  } catch (error) {
    console.error("❌ NOWPayments IPN error:", error.message);
    console.error("Stack trace:", error.stack);

    // Always return 200 to prevent NOWPayments from retrying
    // Log the error for manual investigation
    return res.status(200).json({
      success: false,
      message: "Webhook processing error",
      error: error.message,
    });
  }
});

// ============================================
// ROUTE: NOWPayments Callback (Frontend Redirect)
// GET /webhooks/nowpayments/callback
// ============================================
router.get("/callback", async (req, res) => {
  try {
    const { payment_id, order_id } = req.query;

    if (!payment_id && !order_id) {
      return res.status(400).send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Payment Error</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
            .error { color: #e74c3c; }
          </style>
        </head>
        <body>
          <h1 class="error">❌ Payment Error</h1>
          <p>Missing payment information</p>
        </body>
        </html>
      `);
    }

    // Find payment by NOWPayments ID or order ID
    const identifier = payment_id || order_id;
    let payment = await Payment.findByNowPaymentId(identifier);

    // Fallback: find most recent pending crypto payment
    if (!payment) {
      payment = await Payment.findOne({
        method: "crypto",
        provider: "nowpayments",
        status: "pending",
      }).sort({ createdAt: -1 });
    }

    if (!payment) {
      return res.status(404).send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Payment Not Found</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
            .error { color: #e74c3c; }
          </style>
        </head>
        <body>
          <h1 class="error">❌ Payment Not Found</h1>
          <p>Payment ID: ${identifier}</p>
        </body>
        </html>
      `);
    }

    // Show payment status
    const statusColor =
      payment.status === "paid"
        ? "#27ae60"
        : payment.status === "failed"
        ? "#e74c3c"
        : "#f39c12";
    const statusIcon =
      payment.status === "paid"
        ? "✅"
        : payment.status === "failed"
        ? "❌"
        : "⏳";

    return res.status(200).send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Payment Status</title>
        <style>
          body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
          .status { color: ${statusColor}; }
          .info { background: #f8f9fa; padding: 20px; border-radius: 8px; display: inline-block; }
        </style>
      </head>
      <body>
        <h1 class="status">${statusIcon} Payment ${payment.status.toUpperCase()}</h1>
        <div class="info">
          <p><strong>Reference:</strong> ${payment.reference}</p>
          <p><strong>Amount:</strong> $${payment.amountUSD}</p>
          <p><strong>Method:</strong> Cryptocurrency</p>
        </div>
        <p><small>${
          payment.status === "pending"
            ? "Waiting for blockchain confirmation..."
            : ""
        }</small></p>
        <script>
          // Auto-refresh every 5 seconds to check payment status
          ${
            payment.status === "pending"
              ? "setTimeout(() => location.reload(), 5000);"
              : ""
          }
        </script>
      </body>
      </html>
    `);
  } catch (error) {
    console.error("❌ NOWPayments callback error:", error.message);
    return res.status(500).send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Server Error</title>
        <style>
          body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
          .error { color: #e74c3c; }
        </style>
      </head>
      <body>
        <h1 class="error">❌ Server Error</h1>
        <p>${error.message}</p>
      </body>
      </html>
    `);
  }
});

module.exports = router;
