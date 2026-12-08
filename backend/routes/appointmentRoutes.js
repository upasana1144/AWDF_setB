const express = require('express');
const {
  bookAppointment,
  getMyAppointments,
  getDoctorAppointments,
  getTakenSlots,
  editAppointment,
  cancelAppointment,
  updateAppointmentStatus,
} = require('../controllers/appointmentController');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const validateAppointment = require('../middleware/validateAppointment');

const router = express.Router();

router.post(
  '/',
  authGuard,
  authorize('patient'),
  validateAppointment,
  bookAppointment
);
router.get('/my', authGuard, authorize('patient'), getMyAppointments);
router.get('/doctor', authGuard, authorize('doctor'), getDoctorAppointments);
router.get('/slots', authGuard, getTakenSlots);
router.patch('/:id/reschedule', authGuard, authorize('patient'), editAppointment);
router.patch('/:id', authGuard, authorize('patient'), editAppointment);
router.patch('/:id/cancel', authGuard, cancelAppointment);
router.patch('/:id/status', authGuard, authorize('doctor'), updateAppointmentStatus);

module.exports = router;
