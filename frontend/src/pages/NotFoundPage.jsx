import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function NotFoundPage() {
  const { token, role } = useAuth();

  const backPath =
    !token
      ? '/'
      : role === 'doctor'
      ? '/doctor'
      : role === 'patient'
      ? '/my-appointments'
      : '/';

  return (
    <section className="panel" style={{ maxWidth: '520px', margin: '2.5rem auto', textAlign: 'center' }}>
      <h1>404 – Page Not Found</h1>
      <p className="page-subtitle" style={{ margin: '0.6rem 0 1.25rem' }}>
        The page you requested does not exist in MediSlot.
      </p>
      <Link to={backPath} className="btn btn-primary">
        Go Back Home
      </Link>
    </section>
  );
}
