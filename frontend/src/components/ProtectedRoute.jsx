import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, requiredRole }) {
  const { token, role, logout } = useAuth();

  if (!token) {
    return <Navigate to="/" replace />;
  }

  if (requiredRole && role !== requiredRole) {
    if (role === 'doctor') {
      return <Navigate to="/doctor" replace />;
    }
    if (role === 'patient') {
      return <Navigate to="/my-appointments" replace />;
    }

    return (
      <section className="panel" style={{ maxWidth: '520px', margin: '2rem auto' }}>
        <h1>Access Restricted</h1>
        <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
          Your account role ({role || 'unknown'}) does not have access to this page.
        </p>
        <button type="button" className="btn btn-outline" onClick={() => logout()}>
          Sign Out
        </button>
      </section>
    );
  }

  return children;
}
