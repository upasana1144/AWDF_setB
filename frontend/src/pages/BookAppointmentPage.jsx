import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

const TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

export default function BookAppointmentPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(getTodayDateString);
  const [timeSlot, setTimeSlot] = useState('09:00');
  const [visitType, setVisitType] = useState('in-person');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bookingResult, setBookingResult] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadDoctors() {
      setDoctorsLoading(true);
      try {
        const data = await apiRequest('/doctors');
        if (!active) return;
        const list = data.doctors || [];
        setDoctors(list);
        const firstAvailable = list.find((d) => d.isAvailable) || list[0];
        if (firstAvailable) {
          setDoctorId(firstAvailable._id);
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load doctors');
      } finally {
        if (active) setDoctorsLoading(false);
      }
    }
    loadDoctors();
    return () => {
      active = false;
    };
  }, []);

  // Derived during render from selected doctor and visitType (no separate state)
  const selectedDoctor = doctors.find((d) => d._id === doctorId);
  const payableFee = selectedDoctor
    ? visitType === 'video'
      ? Math.round(selectedDoctor.consultationFee * 0.8)
      : selectedDoctor.consultationFee
    : 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBookingResult(null);
    setSubmitting(true);

    try {
      const data = await apiRequest('/appointments', {
        method: 'POST',
        token,
        body: JSON.stringify({
          doctorId,
          date,
          timeSlot,
          visitType,
        }),
      });
      setBookingResult(data.appointment);
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message || 'Could not book appointment');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Book Appointment</h1>
          <p className="page-subtitle">
            Select a doctor, morning slot, and visit type (20% discount on video visits).
          </p>
        </div>
      </div>

      <div className="panel" style={{ maxWidth: '640px' }}>
        {error && <div className="alert alert-error">{error}</div>}
        {bookingResult && (
          <div className="alert alert-success">
            Appointment booked! Confirmation Number:{' '}
            <strong>{bookingResult.appointmentNo}</strong> (Fee: ₹{bookingResult.fee})
          </div>
        )}

        {doctorsLoading ? (
          <div className="loading-state">Loading available doctors...</div>
        ) : (
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-group">
              <label htmlFor="doctorId">Doctor</label>
              <select
                id="doctorId"
                className="form-control"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                required
              >
                <option value="">-- Select a doctor --</option>
                {doctors.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.name} ({doc.specialization}) – ₹{doc.consultationFee}
                    {!doc.isAvailable ? ' [Unavailable]' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="date">Date</label>
                <input
                  id="date"
                  type="date"
                  className="form-control"
                  min={getTodayDateString()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="timeSlot">Time Slot</label>
                <select
                  id="timeSlot"
                  className="form-control"
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  required
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="visitType">Visit Type</label>
              <select
                id="visitType"
                className="form-control"
                value={visitType}
                onChange={(e) => setVisitType(e.target.value)}
              >
                <option value="in-person">In-Person Consultation</option>
                <option value="video">Video Consultation (20% Off)</option>
              </select>
            </div>

            <div className="fee-banner">
              <span>Payable fee:</span>
              <span className="fee-amount">₹{payableFee}</span>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || !doctorId}
            >
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
