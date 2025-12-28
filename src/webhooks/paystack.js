// ============================================
// FILE: src/webhooks/paystack.js
// PURPOSE: Handle Paystack webhook events
// ============================================

const express = require("express");
const router = express.Router();
const Payment = require("../models/Payment");
const { verifyWebhookSignature } = require("../config/paystack");

// ============================================
// ROUTE: Paystack Webhook Handler
// POST /webhooks/paystack
// ============================================
router.post("/", async (req, res) => {
  try {
    // ====================================
    // 1. VERIFY WEBHOOK SIGNATURE
    // ====================================
    const signature = req.headers["x-paystack-signature"];

    if (!signature) {
      console.error("❌ Paystack webhook: Missing signature header");
      return res.status(400).json({
        success: false,
        message: "Missing webhook signature",
      });
    }

    // Verify the signature
    const isValid = verifyWebhookSignature(signature, req.body);

    if (!isValid) {
      console.error("❌ Paystack webhook: Invalid signature");
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    console.log("✅ Paystack webhook signature verified");

    // ====================================
    // 2. PARSE WEBHOOK EVENT
    // ====================================
    const { event, data } = req.body;

    console.log(`📨 Paystack webhook event received: ${event}`);
    console.log(`📋 Transaction reference: ${data?.reference}`);

    // ====================================
    // 3. HANDLE ONLY charge.success EVENT
    // ====================================
    if (event !== "charge.success") {
      console.log(`⏭️  Ignoring Paystack event: ${event}`);
      return res.status(200).json({
        success: true,
        message: "Event ignored",
      });
    }

    // ====================================
    // 4. VALIDATE EVENT DATA
    // ====================================
    if (!data || !data.reference) {
      console.error("❌ Paystack webhook: Missing transaction data");
      return res.status(400).json({
        success: false,
        message: "Invalid webhook data",
      });
    }

    const { reference, status, amount } = data;

    // Only process successful payments
    if (status !== "success") {
      console.log(`⏭️  Paystack payment not successful: ${status}`);
      return res.status(200).json({
        success: true,
        message: "Payment not successful",
      });
    }

    // ====================================
    // 5. FIND PAYMENT RECORD
    // ====================================
    const payment = await Payment.findByPaystackReference(reference);

    if (!payment) {
      console.error(
        `❌ Payment not found for Paystack reference: ${reference}`
      );
      return res.status(404).json({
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
    // 7. VERIFY AMOUNT MATCHES
    // ====================================
    const expectedAmountKobo = Math.round(payment.amountNGN * 100);
    const receivedAmountKobo = amount;

    if (receivedAmountKobo !== expectedAmountKobo) {
      console.error(`❌ Amount mismatch for ${payment.reference}`);
      console.error(
        `Expected: ${expectedAmountKobo} kobo, Received: ${receivedAmountKobo} kobo`
      );

      // Mark as failed due to amount mismatch
      await payment.markAsFailed();

      return res.status(400).json({
        success: false,
        message: "Amount mismatch",
      });
    }

    // ====================================
    // 8. UPDATE PAYMENT STATUS TO PAID
    // ====================================
    await payment.markAsPaid();

    console.log(`✅ Payment marked as paid: ${payment.reference}`);
    console.log(`💰 Amount: ₦${payment.amountNGN} ($${payment.amountUSD})`);

    // ====================================
    // 9. SEND SUCCESS RESPONSE
    // ====================================
    return res.status(200).json({
      success: true,
      message: "Payment processed successfully",
      paymentReference: payment.reference,
    });
  } catch (error) {
    console.error("❌ Paystack webhook error:", error.message);
    console.error("Stack trace:", error.stack);

    // Always return 200 to prevent Paystack from retrying
    // Log the error for manual investigation
    return res.status(200).json({
      success: false,
      message: "Webhook processing error",
      error: error.message,
    });
  }
});

// ============================================
// ROUTE: Paystack Callback (Frontend Redirect)
// GET /webhooks/paystack/callback
// ============================================
router.get("/callback", async (req, res) => {
  try {
    const { reference, trxref } = req.query;
    const paystackRef = reference || trxref;

    if (!paystackRef) {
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
          <p>Missing payment reference</p>
        </body>
        </html>
      `);
    }

    // Find payment
    const payment = await Payment.findByPaystackReference(paystackRef);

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
          <p>Reference: ${paystackRef}</p>
        </body>
        </html>
      `);
    }

    // Show payment status
    const statusColor = payment.status === "paid" ? "#27ae60" : "#f39c12";
    const statusIcon = payment.status === "paid" ? "✅" : "⏳";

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
          <p><strong>Amount:</strong> $${payment.amountUSD} (₦${
      payment.amountNGN
    })</p>
          <p><strong>Method:</strong> ${payment.method}</p>
        </div>
        <p><small>This page will update automatically. Please wait for webhook confirmation.</small></p>
        <script>
          // Auto-refresh every 3 seconds to check payment status
          setTimeout(() => location.reload(), 3000);
        </script>
      </body>
      </html>
    `);
  } catch (error) {
    console.error("❌ Paystack callback error:", error.message);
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
