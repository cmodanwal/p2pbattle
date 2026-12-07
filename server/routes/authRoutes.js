const express = require('express');
const router = express.Router();
const { registerUser, loginUser, getMe, updateUpiId } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/me', protect, getMe);
router.patch('/upi', protect, updateUpiId);

module.exports = router;
