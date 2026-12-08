import { useState } from 'react';
import {
  STATUS_COLOUR_MAP,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
  formatCurrencyINR,
  formatDateDDMMYYYY,
} from '../constants';

export default function AppointmentCard({
  appointmentNo,
  doctorName,
  date,
  timeSlot,
  visitType,
  status,
  fee,
  onCancel,
  onReschedule,
  onBookAgain,
  onViewReceipt,
  cancellationReason,
  isCancelling = false,
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');

  const badgeStyle = STATUS_COLOUR_MAP[status] || STATUS_COLOUR_MAP.cancelled;
  const statusLabel = STATUS_LABELS[status] || status;
  const visitLabel = VISIT_TYPE_LABELS[visitType] || visitType;

  function handleConfirmCancel() {
    setConfirming(false);
    const trimmed = reason.trim();
    setReason('');
    if (onCancel) {
      onCancel(appointmentNo, trimmed);
    }
  }

  return (
    <article className="appointment-card">
      <div className="card-header">
        <div>
          <span className="appt-no">{appointmentNo}</span>
          <h3 className="doctor-title">{doctorName}</h3>
        </div>
        <div className="badge-group">
          {visitType === 'video' && <span className="tag-video">VIDEO</span>}
          <span
            className="status-pill"
            style={{
              backgroundColor: badgeStyle.bg,
              color: badgeStyle.text,
              borderColor: badgeStyle.border,
            }}
          >
            <span aria-hidden="true">{badgeStyle.symbol}</span> {statusLabel}
          </span>
        </div>
      </div>

      <div className="card-details">
        <div className="detail-item">
          <span className="detail-label">Date</span>
          <span className="detail-value">{formatDateDDMMYYYY(date)}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Time Slot</span>
          <span className="detail-value">{timeSlot}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Visit Type</span>
          <span className="detail-value">{visitLabel}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Fee</span>
          <span className="detail-value">{formatCurrencyINR(fee)}</span>
        </div>
      </div>

      {status === 'cancelled' && cancellationReason && (
        <p className="detail-label" style={{ marginTop: '0.25rem' }}>
          Reason: {cancellationReason}
        </p>
      )}

      <div className="card-actions">
        {status === 'booked' && confirming && !isCancelling ? (
          <div className="inline-confirm-box" role="group" aria-label="Confirm cancellation">
            <div className="form-group" style={{ width: '100%' }}>
              <label htmlFor={`reason-${appointmentNo}`}>
                Cancellation reason (optional)
              </label>
              <input
                id={`reason-${appointmentNo}`}
                type="text"
                className="form-control"
                placeholder="e.g. Schedule conflict"
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <div className="inline-confirm">
              <span className="confirm-text">Are you sure?</span>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmCancel}
                disabled={isCancelling}
              >
                Yes, Cancel
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setConfirming(false);
                  setReason('');
                }}
              >
                Keep
              </button>
            </div>
          </div>
        ) : (
          <div className="action-btn-group">
            {onViewReceipt && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onViewReceipt(appointmentNo)}
              >
                Receipt
              </button>
            )}
            {status === 'completed' && onBookAgain && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onBookAgain(appointmentNo)}
              >
                Book again
              </button>
            )}
            {status === 'booked' && onReschedule && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={isCancelling}
                onClick={() => onReschedule(appointmentNo)}
              >
                Reschedule
              </button>
            )}
            {status === 'booked' && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={isCancelling}
                onClick={() => setConfirming(true)}
              >
                {isCancelling ? 'Cancelling…' : 'Cancel'}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
