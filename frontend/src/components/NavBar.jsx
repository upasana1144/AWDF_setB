import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

const THEME_STORAGE_KEY = 'medislot_theme';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function NavBar() {
  const { user, token, role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const homePath =
    role === 'doctor'
      ? '/doctor'
      : role === 'patient'
      ? '/my-appointments'
      : '/';

  function handleLogout() {
    setMenuOpen(false);
    logout();
    navigate('/');
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-top-row">
          <Link to={token ? homePath : '/'} className="brand" onClick={closeMenu}>
            <span className="brand-dot" aria-hidden="true">+</span>
            <span>MediSlot</span>
            <span className="brand-sub">Clinic Portal</span>
          </Link>

          <button
            type="button"
            className="nav-toggle"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? '✕' : '☰'}
          </button>
        </div>

        <nav
          id="primary-nav"
          className={`nav-links ${menuOpen ? 'open' : ''}`}
          aria-label="Primary Navigation"
        >
          {!token ? (
            <Link
              to="/"
              onClick={closeMenu}
              className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}
            >
              Login
            </Link>
          ) : (
            <>
              {role === 'patient' && (
                <>
                  <Link
                    to="/book"
                    onClick={closeMenu}
                    className={`nav-link ${location.pathname === '/book' ? 'active' : ''}`}
                  >
                    Book Appointment
                  </Link>
                  <Link
                    to="/my-appointments"
                    onClick={closeMenu}
                    className={`nav-link ${
                      location.pathname === '/my-appointments' ? 'active' : ''
                    }`}
                  >
                    My Appointments
                  </Link>
                </>
              )}

              {role === 'doctor' && (
                <Link
                  to="/doctor"
                  onClick={closeMenu}
                  className={`nav-link ${location.pathname === '/doctor' ? 'active' : ''}`}
                >
                  Doctor Panel
                </Link>
              )}

              <div className="nav-user">
                <NotificationBell />
                <span className="user-chip">
                  {user?.name || 'User'} · <strong>{role || 'User'}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-outline btn-sm"
                >
                  Logout
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            className="btn btn-outline btn-sm"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
          </button>
        </nav>
      </div>
    </header>
  );
}
