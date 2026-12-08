const MAX_PER_USER = 25;
const store = new Map();

function addNotification(userId, entry) {
  if (!userId) return;
  const key = String(userId);
  const existing = store.get(key) || [];
  const next = [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      appointmentNo: entry.appointmentNo,
      message: entry.message,
      read: false,
      createdAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_PER_USER);
  store.set(key, next);
}

function getNotifications(userId) {
  if (!userId) return [];
  return store.get(String(userId)) || [];
}

function markAllRead(userId) {
  if (!userId) return [];
  const key = String(userId);
  const updated = (store.get(key) || []).map((n) => ({ ...n, read: true }));
  store.set(key, updated);
  return updated;
}

module.exports = {
  addNotification,
  getNotifications,
  markAllRead,
};
