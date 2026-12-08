const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const appointmentEvents = require('../events/appointmentEvents');
const {
  ALLOWED_TIME_SLOTS,
  ALLOWED_VISIT_TYPES,
  NEXT_STATUS_MAP,
  calculateConsultationFee,
  normalizeToUtcMidnight,
  getClinicNow,
} = require('../config/constants');

function generateAppointmentNo() {
  const randomDigits = Math.floor(100 + Math.random() * 900);
  return `MS${Date.now()}${randomDigits}`;
}

async function bookAppointment(req, res, next) {
  try {
    const { doctorId, timeSlot } = req.body;
    const visitType = req.body.visitType || 'in-person';
    const normalizedDate = req.normalizedDate;

    const doctor = await Doctor.findById(doctorId);
    if (!doctor || !doctor.isAvailable) {
      return res.status(400).json({
        success: false,
        message: 'Doctor does not exist or is not available',
      });
    }

    const existingBooking = await Appointment.findOne({
      doctorId,
      date: normalizedDate,
      timeSlot,
      status: { $ne: 'cancelled' },
    });

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: 'Selected slot is already booked for this doctor',
      });
    }

    const fee = calculateConsultationFee(doctor.consultationFee, visitType);
    const appointmentNo = generateAppointmentNo();

    const appointment = await Appointment.create({
      appointmentNo,
      patientId: req.user.id,
      doctorId,
      date: normalizedDate,
      timeSlot,
      visitType,
      fee,
      status: 'booked',
    });

    await appointment.populate('doctorId', 'name specialization consultationFee');

    appointmentEvents.emit('appointment-booked', {
      appointmentNo: appointment.appointmentNo,
      doctorName: doctor.name,
      date: appointment.date,
      timeSlot: appointment.timeSlot,
      patientId: req.user.id,
      doctorUserId: doctor.userId ? doctor.userId.toString() : null,
    });

    return res.status(201).json({
      success: true,
      message: 'Appointment booked successfully',
      appointment,
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyAppointments(req, res, next) {
  try {
    const appointments = await Appointment.find({ patientId: req.user.id })
      .sort({ date: -1, createdAt: -1 })
      .populate('doctorId', 'name specialization consultationFee');

    return res.status(200).json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (err) {
    return next(err);
  }
}

async function getDoctorAppointments(req, res, next) {
  try {
    const doctor = await Doctor.findOne({ userId: req.user.id }).lean();
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found for this account',
      });
    }

    const dateParam = req.query?.date;
    let targetDate;
    if (dateParam !== undefined && dateParam !== '') {
      targetDate = normalizeToUtcMidnight(dateParam);
      if (!targetDate) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date query parameter (expected YYYY-MM-DD)',
        });
      }
    } else {
      targetDate = getClinicNow().todayUtcMidnight;
    }

    const appointments = await Appointment.find({
      doctorId: doctor._id,
      date: targetDate,
    })
      .sort({ timeSlot: 1 })
      .populate('patientId', 'name email phone');

    return res.status(200).json({
      success: true,
      doctor,
      date: targetDate.toISOString().slice(0, 10),
      count: appointments.length,
      appointments,
    });
  } catch (err) {
    return next(err);
  }
}

async function getTakenSlots(req, res, next) {
  try {
    const { doctorId, date } = req.query || {};

    if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid doctorId query parameter is required',
      });
    }

    const normalizedDate = normalizeToUtcMidnight(date);
    if (!normalizedDate) {
      return res.status(400).json({
        success: false,
        message: 'Valid date query parameter is required',
      });
    }

    const activeBookings = await Appointment.find({
      doctorId,
      date: normalizedDate,
      status: { $ne: 'cancelled' },
    })
      .select('timeSlot -_id')
      .lean();

    return res.status(200).json({
      success: true,
      takenSlots: activeBookings.map((b) => b.timeSlot),
    });
  } catch (err) {
    return next(err);
  }
}

async function editAppointment(req, res, next) {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only edit your own appointments',
      });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: `Only 'booked' appointments can be edited (current status: '${appointment.status}')`,
      });
    }

    const { date, timeSlot, visitType } = req.body || {};

    const nextDate = date !== undefined ? normalizeToUtcMidnight(date) : appointment.date;
    if (!nextDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointment date',
      });
    }

    const nextSlot = timeSlot !== undefined ? timeSlot : appointment.timeSlot;
    if (!ALLOWED_TIME_SLOTS.includes(nextSlot)) {
      return res.status(400).json({
        success: false,
        message: `timeSlot must be one of: ${ALLOWED_TIME_SLOTS.join(', ')}`,
      });
    }

    const nextVisitType = visitType !== undefined ? visitType : appointment.visitType;
    if (!ALLOWED_VISIT_TYPES.includes(nextVisitType)) {
      return res.status(400).json({
        success: false,
        message: `visitType must be one of: ${ALLOWED_VISIT_TYPES.join(', ')}`,
      });
    }

    const { todayUtcMidnight, timeStr } = getClinicNow();
    if (nextDate < todayUtcMidnight) {
      return res.status(400).json({
        success: false,
        message: 'Appointment date cannot be in the past',
      });
    }
    if (nextDate.getTime() === todayUtcMidnight.getTime() && nextSlot <= timeStr) {
      return res.status(400).json({
        success: false,
        message: 'Selected time slot has already passed for today',
      });
    }

    const doctor = await Doctor.findById(appointment.doctorId);
    if (!doctor || !doctor.isAvailable) {
      return res.status(400).json({
        success: false,
        message: 'Doctor is currently unavailable for rescheduling',
      });
    }

    const clash = await Appointment.findOne({
      _id: { $ne: appointment._id },
      doctorId: appointment.doctorId,
      date: nextDate,
      timeSlot: nextSlot,
      status: { $ne: 'cancelled' },
    });

    if (clash) {
      return res.status(409).json({
        success: false,
        message: 'Selected slot is already booked for this doctor',
      });
    }

    appointment.date = nextDate;
    appointment.timeSlot = nextSlot;
    appointment.visitType = nextVisitType;
    appointment.fee = calculateConsultationFee(doctor.consultationFee, nextVisitType);

    await appointment.save();
    await appointment.populate('doctorId', 'name specialization consultationFee');

    return res.status(200).json({
      success: true,
      message: 'Appointment updated successfully',
      appointment,
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelAppointment(req, res, next) {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only cancel your own appointments',
      });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: `Only 'booked' appointments can be cancelled (current status: '${appointment.status}')`,
      });
    }

    const rawReason = req.body?.reason ?? req.body?.cancellationReason ?? '';
    appointment.status = 'cancelled';
    if (typeof rawReason === 'string' && rawReason.trim()) {
      appointment.cancellationReason = rawReason.trim().slice(0, 300);
    }
    await appointment.save();
    await appointment.populate('doctorId', 'name specialization consultationFee');

    return res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully',
      appointment,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateAppointmentStatus(req, res, next) {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    const doctor = await Doctor.findById(appointment.doctorId);
    if (!doctor || !doctor.userId || doctor.userId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only update status on your own appointments',
      });
    }

    const nextStatus = NEXT_STATUS_MAP[appointment.status];
    if (!nextStatus) {
      return res.status(400).json({
        success: false,
        message: `Cannot move appointment forward from '${appointment.status}'`,
      });
    }

    if (req.body && req.body.status !== undefined && req.body.status !== nextStatus) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from '${appointment.status}' to '${req.body.status}'. Must move forward to '${nextStatus}'.`,
      });
    }

    appointment.status = nextStatus;
    await appointment.save();
    await appointment.populate('doctorId', 'name specialization consultationFee');
    await appointment.populate('patientId', 'name email phone');

    return res.status(200).json({
      success: true,
      message: `Appointment status updated to '${nextStatus}'`,
      appointment,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  bookAppointment,
  getMyAppointments,
  getDoctorAppointments,
  getTakenSlots,
  editAppointment,
  cancelAppointment,
  updateAppointmentStatus,
};
