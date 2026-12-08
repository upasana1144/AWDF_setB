import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import {
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
  formatCurrencyINR,
  formatDateDDMMYYYY,
} from '../constants';

export default function ReceiptPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { token, user, logout } = useAuth();

  const [appointment, setAppointment] = useState(location.state?.appointment || null);
  const [loading, setLoading] = useState(!location.state?.appointment);
  const [error, setError] = useState('');

  useEffect(() => {
    if (appointment) return;

    let active = true;
    async function loadAppointment() {
      setLoading(true);
      try {
        const data = await apiRequest('/appointments/my', { token });
        if (!active) return;
        const found = (data.appointments || []).find((a) => a._id === id);
        if (!found) {
          setError('Receipt not found for this appointment.');
        } else {
          setAppointment(found);
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout('expired');
          navigate('/', { replace: true });
          return;
        }
        setError(err.message || 'Unable to load receipt.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAppointment();
    return () => {
      active = false;
    };
  }, [appointment, id, token, logout, navigate]);

  if (loading) {
    return (
      <div className="loading-state" role="status">
        <span className="spinner" aria-hidden="true" /> Loading receipt…
      </div>
    );
  }

  if (error || !appointment) {
    return (
      <section className="panel" style={{ maxWidth: '600px', margin: '1.5rem auto' }}>
        <div className="alert alert-error" role="alert">
          {error || 'Appointment receipt unavailable.'}
        </div>
        <Link to="/my-appointments" className="btn btn-outline btn-sm">
          Back to My Appointments
        </Link>
      </section>
    );
  }

  return (
    <section className="receipt-wrapper">
      <div className="receipt-actions no-print">
        <Link to="/my-appointments" className="btn btn-outline btn-sm">
          ← Back to My Appointments
        </Link>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => window.print()}
        >
          Print Receipt
        </button>
      </div>

      <article className="panel receipt-sheet">
        <header className="receipt-header">
          <div>
            <h1>MediSlot Multi-Speciality Clinic</h1>
            <p className="page-subtitle">Official Appointment Receipt</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="detail-label">Confirmation No</span>
            <div className="appt-no" style={{ fontSize: '0.95rem', fontWeight: 700 }}>
              {appointment.appointmentNo}
            </div>
          </div>
        </header>

        <div className="receipt-grid">
          <div className="detail-item">
            <span className="detail-label">Patient Name</span>
            <span className="detail-value">{user?.name || 'Patient'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Patient Email</span>
            <span className="detail-value">{user?.email || '—'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Doctor</span>
            <span className="detail-value">{appointment.doctorId?.name || 'Doctor'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Specialization</span>
            <span className="detail-value">
              {appointment.doctorId?.specialization || 'Clinic'}
            </span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Appointment Date</span>
            <span className="detail-value">{formatDateDDMMYYYY(appointment.date)}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Time Slot</span>
            <span className="detail-value">{appointment.timeSlot}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Visit Type</span>
            <span className="detail-value">
              {VISIT_TYPE_LABELS[appointment.visitType] || appointment.visitType}
            </span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Status</span>
            <span className="detail-value">
              {STATUS_LABELS[appointment.status] || appointment.status}
            </span>
          </div>
        </div>

        <div className="fee-banner" style={{ marginTop: '1.25rem' }}>
          <span>Total Payable / Paid Fee</span>
          <span className="fee-amount">{formatCurrencyINR(appointment.fee)}</span>
        </div>

        <footer className="receipt-footer">
          <p className="detail-label">
            Generated from MediSlot Clinic Portal · Please carry a valid ID for in-person visits.
          </p>
        </footer>
      </article>
    </section>
  );
}
