// ============================================
// FILE: src/utils/currency.js
// PURPOSE: Currency conversion and formatting utilities
// ============================================

/**
 * Get USD to NGN exchange rate from environment
 * @returns {number} Exchange rate
 */
const getExchangeRate = () => {
  const rate = parseFloat(process.env.USD_TO_NGN_RATE) || 1550;
  return rate;
};

/**
 * Convert USD to NGN
 * @param {number} usd - Amount in USD
 * @returns {number} Amount in NGN (rounded to 2 decimal places)
 */
const convertUSDtoNGN = (usd) => {
  if (!usd || isNaN(usd) || usd < 0) {
    return 0;
  }

  const rate = getExchangeRate();
  const ngn = usd * rate;

  // Round to 2 decimal places
  return Math.round(ngn * 100) / 100;
};

/**
 * Convert NGN to USD
 * @param {number} ngn - Amount in NGN
 * @returns {number} Amount in USD (rounded to 2 decimal places)
 */
const convertNGNtoUSD = (ngn) => {
  if (!ngn || isNaN(ngn) || ngn < 0) {
    return 0;
  }

  const rate = getExchangeRate();
  const usd = ngn / rate;

  // Round to 2 decimal places
  return Math.round(usd * 100) / 100;
};

/**
 * Format amount in USD
 * @param {number} amount - Amount in USD
 * @returns {string} Formatted string (e.g., "$30.00")
 */
const formatUSD = (amount) => {
  if (!amount || isNaN(amount)) {
    return "$0.00";
  }

  return `$${amount.toFixed(2)}`;
};

/**
 * Format amount in NGN
 * @param {number} amount - Amount in NGN
 * @returns {string} Formatted string (e.g., "₦46,500.00")
 */
const formatNGN = (amount) => {
  if (!amount || isNaN(amount)) {
    return "₦0.00";
  }

  return `₦${amount.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Validate minimum deposit amount
 * @param {number} amountUSD - Amount in USD
 * @returns {boolean} True if amount meets minimum requirement
 */
const isValidDepositAmount = (amountUSD) => {
  const minDeposit = parseFloat(process.env.MIN_DEPOSIT_USD) || 30;
  return amountUSD >= minDeposit;
};

/**
 * Get minimum deposit amount
 * @returns {number} Minimum deposit in USD
 */
const getMinimumDeposit = () => {
  return parseFloat(process.env.MIN_DEPOSIT_USD) || 30;
};

/**
 * Convert NGN to Kobo (Paystack uses kobo as smallest unit)
 * @param {number} ngn - Amount in NGN
 * @returns {number} Amount in kobo (1 NGN = 100 kobo)
 */
const convertNGNtoKobo = (ngn) => {
  if (!ngn || isNaN(ngn) || ngn < 0) {
    return 0;
  }

  return Math.round(ngn * 100);
};

/**
 * Convert Kobo to NGN
 * @param {number} kobo - Amount in kobo
 * @returns {number} Amount in NGN
 */
const convertKoboToNGN = (kobo) => {
  if (!kobo || isNaN(kobo) || kobo < 0) {
    return 0;
  }

  return kobo / 100;
};

/**
 * Round amount to 2 decimal places
 * @param {number} amount - Amount to round
 * @returns {number} Rounded amount
 */
const roundAmount = (amount) => {
  if (!amount || isNaN(amount)) {
    return 0;
  }

  return Math.round(amount * 100) / 100;
};

/**
 * Get payment summary with both currencies
 * @param {number} amountUSD - Amount in USD
 * @returns {object} Payment summary
 */
const getPaymentSummary = (amountUSD) => {
  const amountNGN = convertUSDtoNGN(amountUSD);
  const rate = getExchangeRate();

  return {
    usd: {
      amount: roundAmount(amountUSD),
      formatted: formatUSD(amountUSD),
    },
    ngn: {
      amount: roundAmount(amountNGN),
      formatted: formatNGN(amountNGN),
      kobo: convertNGNtoKobo(amountNGN),
    },
    exchangeRate: rate,
    isValid: isValidDepositAmount(amountUSD),
    minimumDeposit: getMinimumDeposit(),
  };
};

module.exports = {
  getExchangeRate,
  convertUSDtoNGN,
  convertNGNtoUSD,
  formatUSD,
  formatNGN,
  isValidDepositAmount,
  getMinimumDeposit,
  convertNGNtoKobo,
  convertKoboToNGN,
  roundAmount,
  getPaymentSummary,
};
