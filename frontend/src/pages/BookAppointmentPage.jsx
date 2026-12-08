import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import {
  TIME_SLOTS,
  VISIT_TYPES,
  VISIT_TYPE_LABELS,
  formatCurrencyINR,
  getLocalTodayString,
  getLocalCurrentTimeHHMM,
} from '../constants';

export default function BookAppointmentPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const prefillDoctorId = location.state?.doctorId || '';
  const prefillVisitType = location.state?.visitType || 'in-person';

  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);

  // Client-side doctor search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [specializationFilter, setSpecializationFilter] = useState('All');
  const [availableOnly, setAvailableOnly] = useState(false);

  // Controlled booking inputs
  const [doctorId, setDoctorId] = useState(prefillDoctorId);
  const [date, setDate] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [visitType, setVisitType] = useState(prefillVisitType);

  const [takenSlots, setTakenSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bookingResult, setBookingResult] = useState(null);

  const localToday = getLocalTodayString();
  const localCurrentTime = getLocalCurrentTimeHHMM();

  useEffect(() => {
    let active = true;
    async function loadDoctors() {
      setDoctorsLoading(true);
      try {
        const data = await apiRequest('/doctors');
        if (active) {
          setDoctors(data.doctors || []);
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load doctors.');
      } finally {
        if (active) setDoctorsLoading(false);
      }
    }
    loadDoctors();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!doctorId || !date || !token) {
      setTakenSlots([]);
      return;
    }

    let active = true;
    async function loadTakenSlots() {
      setSlotsLoading(true);
      try {
        const data = await apiRequest(
          `/appointments/slots?doctorId=${encodeURIComponent(doctorId)}&date=${encodeURIComponent(date)}`,
          { token }
        );
        if (active) {
          const occupied = data.takenSlots || [];
          setTakenSlots(occupied);
          if (occupied.includes(timeSlot)) {
            setTimeSlot('');
          }
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout('expired');
          navigate('/', { replace: true });
          return;
        }
        setTakenSlots([]);
      } finally {
        if (active) setSlotsLoading(false);
      }
    }

    loadTakenSlots();
    return () => {
      active = false;
    };
  }, [doctorId, date, token, logout, navigate, timeSlot]);

  function isSlotDisabled(slot) {
    if (!doctorId || !date) return true;
    if (takenSlots.includes(slot)) return true;
    if (date === localToday && slot <= localCurrentTime) return true;
    return false;
  }

  const specializations = [
    'All',
    ...Array.from(new Set(doctors.map((d) => d.specialization).filter(Boolean))),
  ];

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredDoctors = doctors.filter((doc) => {
    const matchesSearch =
      !normalizedSearch ||
      doc.name.toLowerCase().includes(normalizedSearch) ||
      doc.specialization.toLowerCase().includes(normalizedSearch);
    const matchesSpec =
      specializationFilter === 'All' || doc.specialization === specializationFilter;
    const matchesAvail = !availableOnly || doc.isAvailable;
    return matchesSearch && matchesSpec && matchesAvail;
  });

  // Derived strictly during render from selected doctor and visitType (no fee state)
  const selectedDoctor = doctors.find((d) => d._id === doctorId);
  const baseFee = selectedDoctor ? selectedDoctor.consultationFee : null;
  const payableFee = selectedDoctor
    ? visitType === 'video'
      ? Math.round(baseFee * 0.8)
      : baseFee
    : null;

  const feeSummary = selectedDoctor
    ? visitType === 'video'
      ? `${formatCurrencyINR(payableFee)} (video, 20% off ${formatCurrencyINR(baseFee)})`
      : `${formatCurrencyINR(payableFee)} (in-person)`
    : '—';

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
      setDoctorId('');
      setDate('');
      setTimeSlot('');
      setVisitType('in-person');
      setTakenSlots([]);
    } catch (err) {
      if (err.status === 401) {
        logout('expired');
        navigate('/', { replace: true });
        return;
      }
      if (err.status === 409) {
        setError('That slot was just taken, please pick another.');
        setTakenSlots((prev) =>
          prev.includes(timeSlot) ? prev : [...prev, timeSlot]
        );
        setTimeSlot('');
        return;
      }
      setError(err.message || 'Could not book appointment.');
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
            Find a specialist, select a date, and pick an open morning slot (20% off video visits).
          </p>
        </div>
      </div>

      <div className="panel" style={{ maxWidth: '720px' }}>
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        {bookingResult && (
          <div className="alert alert-success" role="status">
            Appointment booked! Confirmation Number:{' '}
            <strong>{bookingResult.appointmentNo}</strong> (Fee:{' '}
            {formatCurrencyINR(bookingResult.fee)}).{' '}
            <Link to="/my-appointments" className="inline-link">
              View My Appointments
            </Link>
          </div>
        )}

        {doctorsLoading ? (
          <div className="loading-state" role="status">
            <span className="spinner" aria-hidden="true" /> Loading available doctors…
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="doctor-filter-box">
              <div className="form-row-2">
                <div className="form-group">
                  <label htmlFor="doctorSearch">Search Doctor or Speciality</label>
                  <input
                    id="doctorSearch"
                    type="search"
                    className="form-control"
                    placeholder="e.g. Sharma or Cardiology"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="specializationFilter">Specialization</label>
                  <select
                    id="specializationFilter"
                    className="form-control"
                    value={specializationFilter}
                    onChange={(e) => setSpecializationFilter(e.target.value)}
                  >
                    {specializations.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="checkbox-inline" htmlFor="availableOnly">
                <input
                  id="availableOnly"
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                />
                <span>Show available doctors only ({filteredDoctors.length} matching)</span>
              </label>
            </div>

            <div className="form-group">
              <label htmlFor="doctorId">Doctor</label>
              <select
                id="doctorId"
                className="form-control"
                value={doctorId}
                onChange={(e) => {
                  setDoctorId(e.target.value);
                  setTimeSlot('');
                }}
                required
              >
                <option value="">-- Select a doctor --</option>
                {filteredDoctors.map((doc) => (
                  <option
                    key={doc._id}
                    value={doc._id}
                    disabled={!doc.isAvailable}
                  >
                    {doc.name} ({doc.specialization}) –{' '}
                    {formatCurrencyINR(doc.consultationFee)}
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
                  min={localToday}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setTimeSlot('');
                  }}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="visitType">Visit Type</label>
                <select
                  id="visitType"
                  className="form-control"
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value)}
                >
                  {VISIT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {VISIT_TYPE_LABELS[type]}
                      {type === 'video' ? ' Consultation (20% Off)' : ' Consultation'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <span className="slot-grid-label" id="slot-grid-label">
                Select Morning Time Slot{' '}
                {slotsLoading ? '(checking availability…)' : ''}
              </span>
              {!doctorId || !date ? (
                <p className="page-subtitle">
                  Choose a doctor and date to view available slots.
                </p>
              ) : (
                <div
                  className="slot-grid"
                  role="group"
                  aria-labelledby="slot-grid-label"
                >
                  {TIME_SLOTS.map((slot) => {
                    const disabled = isSlotDisabled(slot);
                    const taken = takenSlots.includes(slot);
                    const selected = timeSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={disabled}
                        aria-pressed={selected}
                        className={`slot-btn ${selected ? 'selected' : ''}`}
                        onClick={() => setTimeSlot(slot)}
                      >
                        <span className="slot-time">{slot}</span>
                        <span className="slot-meta">
                          {taken ? 'Booked' : disabled ? 'Passed' : 'Open'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="fee-banner">
              <span>Payable fee:</span>
              <span className="fee-amount">{feeSummary}</span>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || !doctorId || !date || !timeSlot}
            >
              {submitting ? 'Booking…' : 'Confirm Booking'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
