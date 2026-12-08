const express = require('express');
const {
  listNotifications,
  markNotificationsRead,
} = require('../controllers/notificationController');
const authGuard = require('../middleware/authGuard');

const router = express.Router();

router.get('/', authGuard, listNotifications);
router.patch('/read', authGuard, markNotificationsRead);

module.exports = router;
