import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import AppointmentCard from '../components/AppointmentCard';
import {
  APPOINTMENT_STATUSES,
  STATUS_LABELS,
  TIME_SLOTS,
  VISIT_TYPES,
  VISIT_TYPE_LABELS,
  formatCurrencyINR,
  getLocalTodayString,
  getLocalCurrentTimeHHMM,
} from '../constants';

function sortUpcomingFirst(list, todayStr) {
  return [...list].sort((a, b) => {
    const aDate = (a.date || '').slice(0, 10);
    const bDate = (b.date || '').slice(0, 10);
    const aUpcoming = a.status !== 'cancelled' && a.status !== 'completed' && aDate >= todayStr;
    const bUpcoming = b.status !== 'cancelled' && b.status !== 'completed' && bDate >= todayStr;

    if (aUpcoming !== bUpcoming) {
      return aUpcoming ? -1 : 1;
    }

    const aKey = `${aDate} ${a.timeSlot || ''}`;
    const bKey = `${bDate} ${b.timeSlot || ''}`;
    return aUpcoming ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey);
  });
}

export default function MyAppointmentsPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [cancellingNo, setCancellingNo] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [statusFilter, setStatusFilter] = useState('All');
  const [visitTypeFilter, setVisitTypeFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Inline reschedule state
  const [editingAppt, setEditingAppt] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editSlot, setEditSlot] = useState('');
  const [editVisitType, setEditVisitType] = useState('in-person');
  const [editTakenSlots, setEditTakenSlots] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const localToday = getLocalTodayString();
  const localCurrentTime = getLocalCurrentTimeHHMM();

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = setTimeout(() => setToastMessage(''), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let active = true;

    async function fetchAppointments() {
      setLoading(true);
      setError('');
      try {
        const data = await apiRequest('/appointments/my', { token });
        if (active) {
          setAppointments(data.appointments || []);
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout('expired');
          navigate('/', { replace: true });
          return;
        }
        setError('Unable to load your appointments. Please try again.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchAppointments();
    return () => {
      active = false;
    };
  }, [token, logout, navigate, reloadKey]);

  useEffect(() => {
    if (!editingAppt || !editDate || !token) {
      setEditTakenSlots([]);
      return;
    }

    const docId = editingAppt.doctorId?._id || editingAppt.doctorId;
    if (!docId) return;

    let active = true;
    async function loadSlots() {
      try {
        const data = await apiRequest(
          `/appointments/slots?doctorId=${encodeURIComponent(docId)}&date=${encodeURIComponent(editDate)}`,
          { token }
        );
        if (active) {
          setEditTakenSlots(data.takenSlots || []);
        }
      } catch {
        if (active) setEditTakenSlots([]);
      }
    }
    loadSlots();
    return () => {
      active = false;
    };
  }, [editingAppt, editDate, token]);

  function openReschedule(appointmentNo) {
    setActionError('');
    const target = appointments.find((a) => a.appointmentNo === appointmentNo);
    if (!target) return;
    setEditingAppt(target);
    setEditDate((target.date || '').slice(0, 10));
    setEditSlot(target.timeSlot || '09:00');
    setEditVisitType(target.visitType || 'in-person');
  }

  function isEditSlotDisabled(slot) {
    if (!editingAppt) return false;
    const originalDate = (editingAppt.date || '').slice(0, 10);
    const isOwnOriginalSlot = editDate === originalDate && slot === editingAppt.timeSlot;
    if (!isOwnOriginalSlot && editTakenSlots.includes(slot)) return true;
    if (editDate === localToday && slot <= localCurrentTime) return true;
    return false;
  }

  async function handleSaveReschedule(e) {
    e.preventDefault();
    if (!editingAppt) return;
    setActionError('');
    setSavingEdit(true);

    try {
      const data = await apiRequest(`/appointments/${editingAppt._id}/reschedule`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          date: editDate,
          timeSlot: editSlot,
          visitType: editVisitType,
        }),
      });

      setAppointments((prev) =>
        prev.map((item) =>
          item._id === editingAppt._id
            ? { ...item, ...(data.appointment || {}) }
            : item
        )
      );
      setToastMessage(`Appointment ${editingAppt.appointmentNo} rescheduled.`);
      setEditingAppt(null);
    } catch (err) {
      if (err.status === 401) {
        logout('expired');
        navigate('/', { replace: true });
        return;
      }
      if (err.status === 409) {
        setActionError('That slot was just taken, please pick another.');
        return;
      }
      setActionError(err.message || 'Unable to reschedule appointment.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCancel(appointmentNo, reason) {
    setActionError('');
    const target = appointments.find((a) => a.appointmentNo === appointmentNo);
    if (!target) return;

    setCancellingNo(appointmentNo);
    try {
      const data = await apiRequest(`/appointments/${target._id}/cancel`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(reason ? { reason } : {}),
      });

      setAppointments((prev) =>
        prev.map((item) => {
          if (item._id !== target._id) return item;
          if (data?.appointment) {
            return {
              ...item,
              ...data.appointment,
              status: data.appointment.status || 'cancelled',
            };
          }
          return {
            ...item,
            status: 'cancelled',
            ...(reason ? { cancellationReason: reason } : {}),
          };
        })
      );
      if (editingAppt?._id === target._id) {
        setEditingAppt(null);
      }
      setToastMessage(`Appointment ${appointmentNo} has been cancelled.`);
    } catch (err) {
      if (err.status === 401) {
        logout('expired');
        navigate('/', { replace: true });
        return;
      }
      setActionError(err.message || 'Unable to cancel appointment.');
    } finally {
      setCancellingNo('');
    }
  }

  function handleBookAgain(appointmentNo) {
    const target = appointments.find((a) => a.appointmentNo === appointmentNo);
    if (!target) return;
    navigate('/book', {
      state: {
        doctorId: target.doctorId?._id || target.doctorId || '',
        visitType: target.visitType || 'in-person',
      },
    });
  }

  function handleViewReceipt(appointmentNo) {
    const target = appointments.find((a) => a.appointmentNo === appointmentNo);
    if (!target) return;
    navigate(`/appointments/${target._id}/receipt`, {
      state: { appointment: target },
    });
  }

  function clearFilters() {
    setStatusFilter('All');
    setVisitTypeFilter('All');
    setSearchTerm('');
  }

  const sortedAppointments = sortUpcomingFirst(appointments, localToday);
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredAppointments = sortedAppointments.filter((a) => {
    const matchesStatus = statusFilter === 'All' || a.status === statusFilter;
    const matchesType = visitTypeFilter === 'All' || a.visitType === visitTypeFilter;
    const doctorName = (a.doctorId?.name || '').toLowerCase();
    const apptNo = (a.appointmentNo || '').toLowerCase();
    const matchesSearch =
      !normalizedSearch ||
      doctorName.includes(normalizedSearch) ||
      apptNo.includes(normalizedSearch);
    return matchesStatus && matchesType && matchesSearch;
  });

  const hasActiveFilters =
    statusFilter !== 'All' || visitTypeFilter !== 'All' || searchTerm.trim() !== '';

  const totalCount = appointments.length;
  const upcomingCount = appointments.filter(
    (a) => a.status !== 'cancelled' && a.status !== 'completed' && (a.date || '').slice(0, 10) >= localToday
  ).length;
  const completedCount = appointments.filter((a) => a.status === 'completed').length;
  const cancelledCount = appointments.filter((a) => a.status === 'cancelled').length;

  const editDoctorFee = editingAppt?.doctorId?.consultationFee;
  const editPreviewFee =
    typeof editDoctorFee === 'number'
      ? editVisitType === 'video'
        ? Math.round(editDoctorFee * 0.8)
        : editDoctorFee
      : null;

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>My Appointments</h1>
          <p className="page-subtitle">
            Track, reschedule, print receipts, and manage your clinic and video bookings.
          </p>
        </div>
        <div className="header-actions">
          {!loading && !error && appointments.length > 0 && (
            <span className="results-count">
              Showing {filteredAppointments.length} of {appointments.length}
            </span>
          )}
          <Link to="/book" className="btn btn-primary btn-sm">
            + Book New
          </Link>
        </div>
      </div>

      {!loading && !error && totalCount > 0 && (
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Total</span>
            <strong className="stat-value">{totalCount}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Upcoming</span>
            <strong className="stat-value">{upcomingCount}</strong>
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
      )}

      <div className="filters-bar panel">
        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
          <label htmlFor="searchAppt">Search Doctor or ID</label>
          <input
            id="searchAppt"
            type="search"
            className="form-control"
            placeholder="e.g. Sharma or MS..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label htmlFor="statusFilter">Filter by Status</label>
          <select
            id="statusFilter"
            className="form-control"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All</option>
            {APPOINTMENT_STATUSES.map((opt) => (
              <option key={opt} value={opt}>
                {STATUS_LABELS[opt]}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="visitTypeFilter">Filter by Visit Type</label>
          <select
            id="visitTypeFilter"
            className="form-control"
            value={visitTypeFilter}
            onChange={(e) => setVisitTypeFilter(e.target.value)}
          >
            <option value="All">All</option>
            {VISIT_TYPES.map((opt) => (
              <option key={opt} value={opt}>
                {VISIT_TYPE_LABELS[opt]}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        )}
      </div>

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}

      {editingAppt && (
        <div className="panel edit-panel" role="region" aria-label="Reschedule Appointment">
          <div className="card-header" style={{ marginBottom: '0.75rem' }}>
            <div>
              <h2>Reschedule {editingAppt.appointmentNo}</h2>
              <p className="page-subtitle">
                {editingAppt.doctorId?.name || 'Doctor'} ({editingAppt.doctorId?.specialization || 'Clinic'})
              </p>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setEditingAppt(null)}
            >
              Close
            </button>
          </div>

          <form onSubmit={handleSaveReschedule} className="form-grid">
            <div className="form-row-3">
              <div className="form-group">
                <label htmlFor="editDate">New Date</label>
                <input
                  id="editDate"
                  type="date"
                  className="form-control"
                  min={localToday}
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="editSlot">New Time Slot</label>
                <select
                  id="editSlot"
                  className="form-control"
                  value={editSlot}
                  onChange={(e) => setEditSlot(e.target.value)}
                  required
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot} disabled={isEditSlotDisabled(slot)}>
                      {slot}
                      {isEditSlotDisabled(slot) ? ' (Unavailable)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="editVisitType">Visit Type</label>
                <select
                  id="editVisitType"
                  className="form-control"
                  value={editVisitType}
                  onChange={(e) => setEditVisitType(e.target.value)}
                >
                  {VISIT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {VISIT_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="edit-footer">
              <span className="results-count">
                Updated Fee:{' '}
                <strong>
                  {editPreviewFee !== null
                    ? formatCurrencyINR(editPreviewFee)
                    : 'Calculated on save'}
                </strong>
              </span>
              <div className="action-btn-group">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setEditingAppt(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingEdit}>
                  {savingEdit ? 'Saving…' : 'Save Reschedule'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="cards-grid" aria-busy="true" aria-label="Loading appointments">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton-card" />
          ))}
        </div>
      ) : error ? (
        <div className="alert alert-error error-retry-box" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Try again
          </button>
        </div>
      ) : appointments.length === 0 ? (
        <div className="empty-state">
          <p>You have no appointments yet.</p>
          <Link to="/book" className="btn btn-primary btn-sm" style={{ marginTop: '0.75rem' }}>
            Book an Appointment
          </Link>
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="empty-state">
          <p>No appointments match the selected filters.</p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ marginTop: '0.75rem' }}
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="cards-grid">
          {filteredAppointments.map((appt) => (
            <AppointmentCard
              key={appt._id || appt.appointmentNo}
              appointmentNo={appt.appointmentNo}
              doctorName={appt.doctorId?.name || 'Doctor'}
              date={appt.date}
              timeSlot={appt.timeSlot}
              visitType={appt.visitType}
              status={appt.status}
              fee={appt.fee}
              cancellationReason={appt.cancellationReason}
              onCancel={handleCancel}
              onReschedule={openReschedule}
              onBookAgain={handleBookAgain}
              onViewReceipt={handleViewReceipt}
              isCancelling={cancellingNo === appt.appointmentNo}
            />
          ))}
        </div>
      )}
    </section>
  );
}
