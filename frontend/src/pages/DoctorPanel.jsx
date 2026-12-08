import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

export default function DoctorPanel() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [appointmentId, setAppointmentId] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadDoctors() {
      setLoadingDoctors(true);
      try {
        const data = await apiRequest('/doctors');
        if (active) setDoctors(data.doctors || []);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load doctors');
      } finally {
        if (active) setLoadingDoctors(false);
      }
    }
    loadDoctors();
    return () => {
      active = false;
    };
  }, []);

  async function handleToggleAvailability(docId) {
    setError('');
    setStatusMessage('');
    try {
      const data = await apiRequest(`/doctors/${docId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({}),
      });
      setDoctors((prev) =>
        prev.map((d) => (d._id === docId ? data.doctor : d))
      );
      setStatusMessage(
        `${data.doctor.name} availability set to ${data.doctor.isAvailable ? 'Available' : 'Unavailable'}`
      );
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message || 'Failed to update availability');
    }
  }

  async function handleAdvanceStatus(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const data = await apiRequest(`/appointments/${appointmentId.trim()}/status`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({}),
      });
      setStatusMessage(
        `Appointment ${data.appointment.appointmentNo} moved to '${data.appointment.status}'`
      );
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message || 'Failed to update appointment status');
    }
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Doctor Panel</h1>
          <p className="page-subtitle">
            Lazy-loaded clinical tools for patient visit progression and doctor availability.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {statusMessage && <div className="alert alert-success">{statusMessage}</div>}

      <div className="form-grid" style={{ gap: '1.5rem' }}>
        <div className="panel">
          <h2>Appointment Status Progression</h2>
          <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
            Placeholder &amp; quick transition console: advances visits sequentially (booked → checked-in → in-consultation → completed).
          </p>

          <form onSubmit={handleAdvanceStatus} className="filters-bar" style={{ marginBottom: 0 }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label htmlFor="appointmentId">Appointment MongoDB ID</label>
              <input
                id="appointmentId"
                type="text"
                className="form-control"
                placeholder="Paste appointment _id to advance to next stage"
                value={appointmentId}
                onChange={(e) => setAppointmentId(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Advance Next Status
            </button>
          </form>
        </div>

        <div className="panel">
          <h2>Doctor Availability &amp; Cache Control</h2>
          <p className="page-subtitle">
            Toggling availability invalidates the cached GET /api/v1/doctors response.
          </p>

          {loadingDoctors ? (
            <div className="loading-state" style={{ marginTop: '1rem' }}>
              Loading doctor roster...
            </div>
          ) : (
            <table className="doctor-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Specialization</th>
                  <th>Fee</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map((doc) => (
                  <tr key={doc._id}>
                    <td>{doc.name}</td>
                    <td>{doc.specialization}</td>
                    <td>₹{doc.consultationFee}</td>
                    <td>{doc.isAvailable ? 'Available' : 'Unavailable'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleToggleAvailability(doc._id)}
                      >
                        Toggle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
