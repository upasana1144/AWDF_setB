import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import {
  STATUS_COLOUR_MAP,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
  formatCurrencyINR,
  formatDateDDMMYYYY,
  getLocalTodayString,
} from '../constants';

const NEXT_STAGE_LABEL = {
  booked: 'Check In',
  'checked-in': 'Start Consultation',
  'in-consultation': 'Mark Completed',
};

function shiftDateString(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function DoctorPanel() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [selectedDate, setSelectedDate] = useState(getLocalTodayString);
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [togglingAvailability, setTogglingAvailability] = useState(false);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = setTimeout(() => setToastMessage(''), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let active = true;
    async function loadSchedule() {
      setLoading(true);
      setError('');
      try {
        const data = await apiRequest(
          `/appointments/doctor?date=${encodeURIComponent(selectedDate)}`,
          { token }
        );
        if (active) {
          setDoctorProfile(data.doctor || null);
          setAppointments(data.appointments || []);
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout('expired');
          navigate('/', { replace: true });
          return;
        }
        setError(err.message || 'Unable to load doctor schedule.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSchedule();
    return () => {
      active = false;
    };
  }, [selectedDate, token, logout, navigate]);

  async function handleToggleAvailability() {
    if (!doctorProfile) return;
    setError('');
    setTogglingAvailability(true);
    try {
      const data = await apiRequest(`/doctors/${doctorProfile._id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({}),
      });
      setDoctorProfile(data.doctor);
      setToastMessage(
        `You are now marked as ${data.doctor.isAvailable ? 'Available' : 'Unavailable'}.`
      );
    } catch (err) {
      if (err.status === 401) {
        logout('expired');
        navigate('/', { replace: true });
        return;
      }
      setError(err.message || 'Failed to update availability.');
    } finally {
      setTogglingAvailability(false);
    }
  }

  async function handleAdvanceStatus(apptId) {
    setError('');
    setUpdatingId(apptId);
    try {
      const data = await apiRequest(`/appointments/${apptId}/status`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({}),
      });

      setAppointments((prev) =>
        prev.map((item) => (item._id === apptId ? data.appointment : item))
      );
      setToastMessage(
        `Appointment ${data.appointment.appointmentNo} moved to ${
          STATUS_LABELS[data.appointment.status] || data.appointment.status
        }.`
      );
    } catch (err) {
      if (err.status === 401) {
        logout('expired');
        navigate('/', { replace: true });
        return;
      }
      setError(err.message || 'Unable to update appointment status.');
    } finally {
      setUpdatingId('');
    }
  }

  const bookedCount = appointments.filter((a) => a.status === 'booked').length;
  const checkedInCount = appointments.filter((a) => a.status === 'checked-in').length;
  const inConsultCount = appointments.filter((a) => a.status === 'in-consultation').length;
  const completedCount = appointments.filter((a) => a.status === 'completed').length;
  const cancelledCount = appointments.filter((a) => a.status === 'cancelled').length;

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Doctor Panel</h1>
          <p className="page-subtitle">
            Manage daily clinic schedule, availability, and patient visit progression.
          </p>
        </div>

        <div className="day-nav" role="group" aria-label="Schedule date navigation">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setSelectedDate((d) => shiftDateString(d, -1))}
          >
            ◀ Prev
          </button>
          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor="scheduleDate" className="sr-only">
              Schedule Date
            </label>
            <input
              id="scheduleDate"
              type="date"
              className="form-control"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
            />
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setSelectedDate((d) => shiftDateString(d, 1))}
          >
            Next ▶
          </button>
        </div>
      </div>

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {doctorProfile && (
        <div className="panel doctor-hero" style={{ marginBottom: '1.25rem' }}>
          <div>
            <span className="detail-label">Clinic Profile</span>
            <h2 style={{ marginTop: '0.15rem' }}>{doctorProfile.name}</h2>
            <p className="page-subtitle">
              {doctorProfile.specialization} · Consultation Fee:{' '}
              <strong>{formatCurrencyINR(doctorProfile.consultationFee)}</strong>
            </p>
          </div>
          <div className="doctor-availability-box">
            <span
              className="status-pill"
              style={{
                backgroundColor: doctorProfile.isAvailable ? '#dcfce7' : '#f1f5f9',
                color: doctorProfile.isAvailable ? '#15803d' : '#475569',
                borderColor: doctorProfile.isAvailable ? '#86efac' : '#cbd5e1',
              }}
            >
              {doctorProfile.isAvailable ? '✓ Available' : '✕ Unavailable'}
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={togglingAvailability}
              onClick={handleToggleAvailability}
            >
              {togglingAvailability
                ? 'Updating…'
                : doctorProfile.isAvailable
                ? 'Set Unavailable'
                : 'Set Available'}
            </button>
          </div>
        </div>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Booked</span>
          <strong className="stat-value">{bookedCount}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Checked In</span>
          <strong className="stat-value">{checkedInCount}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">In Consultation</span>
          <strong className="stat-value">{inConsultCount}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Completed</span>
          <strong className="stat-value">{completedCount}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Cancelled</span>
          <strong className="stat-value">{cancelledCount}</strong>
        </div>
      </div>

      <div className="panel">
        <div className="card-header" style={{ marginBottom: '1rem' }}>
          <div>
            <h2>Appointment Status Updates ({formatDateDDMMYYYY(selectedDate)})</h2>
            <p className="page-subtitle">
              Advance each patient sequentially: Booked → Checked In → In Consultation → Completed.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="loading-state" role="status">
            <span className="spinner" aria-hidden="true" /> Loading schedule…
          </div>
        ) : appointments.length === 0 ? (
          <div className="empty-state">
            <p>No appointments scheduled for {formatDateDDMMYYYY(selectedDate)}.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="doctor-table">
              <thead>
                <tr>
                  <th>Appt No</th>
                  <th>Patient</th>
                  <th>Time</th>
                  <th>Visit</th>
                  <th>Fee</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {appointments.map((appt) => {
                  const badge = STATUS_COLOUR_MAP[appt.status] || STATUS_COLOUR_MAP.cancelled;
                  const nextLabel = NEXT_STAGE_LABEL[appt.status];
                  const isBusy = updatingId === appt._id;

                  return (
                    <tr key={appt._id}>
                      <td className="appt-no">{appt.appointmentNo}</td>
                      <td>
                        <div>
                          <strong>{appt.patientId?.name || 'Patient'}</strong>
                        </div>
                        <div className="detail-label">{appt.patientId?.phone || ''}</div>
                      </td>
                      <td>{appt.timeSlot}</td>
                      <td>
                        {appt.visitType === 'video' ? (
                          <span className="tag-video">VIDEO</span>
                        ) : (
                          VISIT_TYPE_LABELS[appt.visitType] || appt.visitType
                        )}
                      </td>
                      <td>{formatCurrencyINR(appt.fee)}</td>
                      <td>
                        <span
                          className="status-pill"
                          style={{
                            backgroundColor: badge.bg,
                            color: badge.text,
                            borderColor: badge.border,
                          }}
                        >
                          <span aria-hidden="true">{badge.symbol}</span>{' '}
                          {STATUS_LABELS[appt.status] || appt.status}
                        </span>
                      </td>
                      <td>
                        {nextLabel ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={isBusy}
                            onClick={() => handleAdvanceStatus(appt._id)}
                          >
                            {isBusy ? 'Updating…' : nextLabel}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
