const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const emergencyController = require('../controllers/emergencyController');

// Strict rate limiter for admin-only Twilio test calls (max 3 per 15 minutes per admin/IP)
const TEST_CALL_WINDOW_MS = 15 * 60 * 1000;
const TEST_CALL_MAX_REQUESTS = 3;
const testCallHits = new Map();

const testCallRateLimiter = (req, res, next) => {
  const now = Date.now();
  const key = req.admin?.email || req.ip || 'unknown';

  // Opportunistic cleanup to prevent unbounded growth
  if (testCallHits.size > 200) {
    for (const [k, entry] of testCallHits.entries()) {
      if (now > entry.resetAt) testCallHits.delete(k);
    }
  }

  const current = testCallHits.get(key);
  if (!current || now > current.resetAt) {
    testCallHits.set(key, { count: 1, resetAt: now + TEST_CALL_WINDOW_MS });
    return next();
  }

  if (current.count >= TEST_CALL_MAX_REQUESTS) {
    return res.status(429).json({
      success: false,
      message: 'Too many test call requests. Please wait before trying again.',
    });
  }

  current.count += 1;
  return next();
};

// Admin-only + rate-limited voice test endpoint (prevents regular users from triggering paid Twilio calls)
router.post('/test-call', adminMiddleware, testCallRateLimiter, emergencyController.testCall);

// All remaining emergency routes require standard user JWT authentication
router.use(authMiddleware);

router.get('/', emergencyController.getAll);
router.post('/trigger', emergencyController.trigger);
router.put('/:id/resolve', emergencyController.resolve);

module.exports = router;