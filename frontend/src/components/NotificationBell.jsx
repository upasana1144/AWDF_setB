import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

const POLL_INTERVAL_MS = 60000;

export default function NotificationBell() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiRequest('/notifications', { token });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (err) {
      if (err.status === 401) {
        logout('expired');
        navigate('/', { replace: true });
      }
    }
  }, [token, logout, navigate]);

  useEffect(() => {
    if (!token) return undefined;
    fetchNotifications();
    const intervalId = setInterval(fetchNotifications, POLL_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [token, fetchNotifications]);

  async function handleToggleOpen() {
    const nextOpen = !open;
    setOpen(nextOpen);

    if (nextOpen && unreadCount > 0 && token) {
      try {
        const data = await apiRequest('/notifications/read', {
          method: 'PATCH',
          token,
        });
        setNotifications(data.notifications || []);
        setUnreadCount(0);
      } catch {
        // Keep popover usable even if mark-read fails silently
      }
    }
  }

  return (
    <div className="notif-wrapper">
      <button
        type="button"
        className="btn btn-outline btn-sm notif-btn"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        onClick={handleToggleOpen}
      >
        <span aria-hidden="true">🔔</span>
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notif-popover panel" role="region" aria-label="Notifications">
          <div className="notif-header">
            <strong>Notifications</strong>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setOpen(false)}
            >
              Close
            </button>
          </div>

          {notifications.length === 0 ? (
            <p className="detail-label" style={{ padding: '0.5rem 0' }}>
              No recent booking notifications.
            </p>
          ) : (
            <ul className="notif-list">
              {notifications.slice(0, 6).map((item) => (
                <li
                  key={item.id}
                  className={`notif-item ${item.read ? '' : 'unread'}`}
                >
                  <p>{item.message}</p>
                  <span className="detail-label">
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
