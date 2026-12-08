const { getNotifications, markAllRead } = require('../utils/notificationsStore');

function listNotifications(req, res) {
  const notifications = getNotifications(req.user.id);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return res.status(200).json({
    success: true,
    unreadCount,
    notifications,
  });
}

function markNotificationsRead(req, res) {
  const notifications = markAllRead(req.user.id);

  return res.status(200).json({
    success: true,
    unreadCount: 0,
    notifications,
  });
}

module.exports = {
  listNotifications,
  markNotificationsRead,
};
