import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function NavBar() {
  const { user, token, role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={token ? '/my-appointments' : '/'} className="brand">
          <span className="brand-dot" aria-hidden="true">+</span>
          <span>MediSlot</span>
          <span className="brand-sub">Clinic Portal</span>
        </Link>

        <nav className="nav-links" aria-label="Primary Navigation">
          {!token ? (
            <Link
              to="/"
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
                    className={`nav-link ${location.pathname === '/book' ? 'active' : ''}`}
                  >
                    Book Appointment
                  </Link>
                  <Link
                    to="/my-appointments"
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
                  className={`nav-link ${location.pathname === '/doctor' ? 'active' : ''}`}
                >
                  Doctor Panel
                </Link>
              )}

              <div className="nav-user">
                <span className="user-chip">
                  {user?.name || 'User'} · <strong>{role}</strong>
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
        </nav>
      </div>
    </header>
  );
}
