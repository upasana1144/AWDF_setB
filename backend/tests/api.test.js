const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_medislot_exam';

const app = require('../app');
const connectDB = require('../config/db');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const appointmentEvents = require('../events/appointmentEvents');
const { cache, DOCTORS_CACHE_KEY } = require('../utils/cache');
const { getClinicNow } = require('../config/constants');

require('../listeners/reminderListener');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/medislot_test';

function getFutureDateString(daysAhead = 2) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

describe('MediSlot Set B API Integration Tests', () => {
  let patientToken;
  let secondPatientToken;
  let doctorToken;
  let otherDoctorToken;
  let availableDoctor;
  let secondDoctor;
  let unavailableDoctor;
  let bookedAppointmentId;
  let bookedAppointmentNo;

  before(async () => {
    await connectDB(TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
    await Appointment.syncIndexes();
    cache.flushAll();

    const docPassword = await bcrypt.hash('Doctor@123', 10);
    const primaryDoctorUser = await User.create({
      name: 'Dr. Ananya Sharma',
      email: 'doctor@test.com',
      password: docPassword,
      phone: '9876543210',
      role: 'doctor',
    });

    const otherDoctorUser = await User.create({
      name: 'Dr. Vikram Patel',
      email: 'doctor2@test.com',
      password: docPassword,
      phone: '9876543211',
      role: 'doctor',
    });

    const doctors = await Doctor.insertMany([
      {
        userId: primaryDoctorUser._id,
        name: 'Dr. Ananya Sharma',
        specialization: 'Cardiology',
        consultationFee: 500,
        isAvailable: true,
      },
      {
        userId: otherDoctorUser._id,
        name: 'Dr. Vikram Patel',
        specialization: 'Orthopedics',
        consultationFee: 700,
        isAvailable: true,
      },
      {
        userId: null,
        name: 'Dr. Rajesh Kulkarni',
        specialization: 'Neurology',
        consultationFee: 900,
        isAvailable: false,
      },
    ]);

    availableDoctor = doctors[0];
    secondDoctor = doctors[1];
    unavailableDoctor = doctors[2];
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  });

  it('POST /api/v1/auth/register forces role to patient and hides password hash', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Aarav Mehta',
        email: 'aarav@test.com',
        password: 'Password@123',
        phone: '9876501234',
        role: 'doctor',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.user.role, 'patient');
    assert.equal(res.body.user.password, undefined);
  });

  it('POST /api/v1/auth/register returns 409 on duplicate email (code 11000) and 400 on invalid phone', async () => {
    const dupRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Aarav Clone',
        email: 'aarav@test.com',
        password: 'Password@123',
        phone: '9876501234',
      });
    assert.equal(dupRes.status, 409);

    const invalidPhoneRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Bad Phone',
        email: 'badphone@test.com',
        password: 'Password@123',
        phone: '12345',
      });
    assert.equal(invalidPhoneRes.status, 400);
    assert.ok(Array.isArray(invalidPhoneRes.body.errors));
  });

  it('POST /api/v1/auth/login issues JWT for patient and doctors without exposing password hash', async () => {
    const patientRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'aarav@test.com', password: 'Password@123' });

    assert.equal(patientRes.status, 200);
    assert.ok(patientRes.body.token);
    assert.equal(patientRes.body.user.role, 'patient');
    assert.equal(patientRes.body.user.password, undefined);
    patientToken = patientRes.body.token;

    await request(app).post('/api/v1/auth/register').send({
      name: 'Priya Shah',
      email: 'priya@test.com',
      password: 'Password@123',
      phone: '9123450000',
    });
    const secondRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'priya@test.com', password: 'Password@123' });
    secondPatientToken = secondRes.body.token;

    const docRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'doctor@test.com', password: 'Doctor@123' });

    assert.equal(docRes.status, 200);
    assert.equal(docRes.body.user.role, 'doctor');
    doctorToken = docRes.body.token;

    const otherDocRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'doctor2@test.com', password: 'Doctor@123' });
    assert.equal(otherDocRes.status, 200);
    otherDoctorToken = otherDocRes.body.token;
  });

  it('GET /api/v1/doctors caches with MISS/HIT and PATCH /doctors/:id enforces doctor ownership & invalidates cache', async () => {
    cache.del(DOCTORS_CACHE_KEY);

    const missRes = await request(app).get('/api/v1/doctors');
    assert.equal(missRes.status, 200);
    assert.equal(missRes.headers['x-cache'], 'MISS');
    assert.equal(missRes.body.doctors.length, 3);

    const hitRes = await request(app).get('/api/v1/doctors');
    assert.equal(hitRes.status, 200);
    assert.equal(hitRes.headers['x-cache'], 'HIT');

    // Patient must get 403
    const patientForbiddenRes = await request(app)
      .patch(`/api/v1/doctors/${availableDoctor._id}`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({});
    assert.equal(patientForbiddenRes.status, 403);

    // Another doctor must get 403 when toggling someone else's availability
    const otherDocForbiddenRes = await request(app)
      .patch(`/api/v1/doctors/${availableDoctor._id}`)
      .set('Authorization', `Bearer ${otherDoctorToken}`)
      .send({});
    assert.equal(otherDocForbiddenRes.status, 403);

    // Own doctor toggles availability -> 200 & cache invalidated
    const toggleRes = await request(app)
      .patch(`/api/v1/doctors/${availableDoctor._id}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ isAvailable: false });
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.doctor.isAvailable, false);

    const afterInvalidateRes = await request(app).get('/api/v1/doctors');
    assert.equal(afterInvalidateRes.headers['x-cache'], 'MISS');

    // Restore availableDoctor back to available: true
    await request(app)
      .patch(`/api/v1/doctors/${availableDoctor._id}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ isAvailable: true });
  });

  it('POST /api/v1/appointments validates input & past today slots, computes video fee (80%), emits event without blocking 201', async () => {
    const futureDate = getFutureDateString(3);

    // Missing token -> 401
    const unauthRes = await request(app).post('/api/v1/appointments').send({});
    assert.equal(unauthRes.status, 401);

    // Invalid ObjectId / past date -> 400
    const badInputRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId: 'not-an-object-id',
        date: '2020-01-01',
        timeSlot: '09:00',
        visitType: 'video',
      });
    assert.equal(badInputRes.status, 400);

    // If current clinic time is past 09:00, booking 09:00 today must return 400
    const clinicNow = getClinicNow();
    if (clinicNow.timeStr >= '09:00') {
      const pastSlotTodayRes = await request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${patientToken}`)
        .send({
          doctorId: availableDoctor._id.toString(),
          date: clinicNow.dateStr,
          timeSlot: '09:00',
          visitType: 'in-person',
        });
      assert.equal(pastSlotTodayRes.status, 400);
    }

    // Unavailable doctor -> 400
    const unavailRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId: unavailableDoctor._id.toString(),
        date: futureDate,
        timeSlot: '09:00',
        visitType: 'in-person',
      });
    assert.equal(unavailRes.status, 400);

    let eventPayload = null;
    appointmentEvents.once('appointment-booked', (payload) => {
      eventPayload = payload;
    });

    const startMs = Date.now();
    const bookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId: availableDoctor._id.toString(),
        date: futureDate,
        timeSlot: '10:00',
        visitType: 'video',
        fee: 1,
      });
    const durationMs = Date.now() - startMs;

    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.body.appointment.fee, 400);
    assert.match(bookRes.body.appointment.appointmentNo, /^MS\d+/);
    assert.ok(durationMs < 1500, `Expected non-blocking <1500ms, got ${durationMs}ms`);
    assert.ok(eventPayload);
    assert.equal(eventPayload.appointmentNo, bookRes.body.appointment.appointmentNo);

    bookedAppointmentId = bookRes.body.appointment._id;
    bookedAppointmentNo = bookRes.body.appointment.appointmentNo;

    // GET /api/v1/appointments/slots returns taken slots for that doctor & date
    const slotsRes = await request(app)
      .get(`/api/v1/appointments/slots?doctorId=${availableDoctor._id}&date=${futureDate}`)
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(slotsRes.status, 200);
    assert.deepEqual(slotsRes.body.takenSlots, ['10:00']);

    // Double booking same slot -> 409
    const clashRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${secondPatientToken}`)
      .send({
        doctorId: availableDoctor._id.toString(),
        date: futureDate,
        timeSlot: '10:00',
        visitType: 'in-person',
      });
    assert.equal(clashRes.status, 409);
  });

  it('Concurrent simultaneous booking on same slot returns one 201 and one 409 atomically', async () => {
    const futureDate = getFutureDateString(5);
    const payload = {
      doctorId: secondDoctor._id.toString(),
      date: futureDate,
      timeSlot: '11:30',
      visitType: 'in-person',
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(payload),
      request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${secondPatientToken}`)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409]);
  });

  it('GET /api/v1/appointments/my populates doctorId, supports cancel + rebook, and enforces doctor ownership on status updates', async () => {
    const myRes = await request(app)
      .get('/api/v1/appointments/my')
      .set('Authorization', `Bearer ${patientToken}`);

    assert.equal(myRes.status, 200);
    assert.ok(myRes.body.appointments.length >= 1);
    const first = myRes.body.appointments[0];
    assert.ok(first.doctorId.name);
    assert.ok(first.doctorId.specialization);

    // Non-owner cannot cancel -> 403
    const otherCancelRes = await request(app)
      .patch(`/api/v1/appointments/${bookedAppointmentId}/cancel`)
      .set('Authorization', `Bearer ${secondPatientToken}`);
    assert.equal(otherCancelRes.status, 403);

    // Owner cancels with optional reason -> 200
    const cancelRes = await request(app)
      .patch(`/api/v1/appointments/${bookedAppointmentId}/cancel`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ reason: 'Schedule conflict' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.appointment.status, 'cancelled');
    assert.equal(cancelRes.body.appointment.cancellationReason, 'Schedule conflict');
    assert.equal(cancelRes.body.appointment.appointmentNo, bookedAppointmentNo);

    // Cancelling again -> 400
    const cancelAgainRes = await request(app)
      .patch(`/api/v1/appointments/${bookedAppointmentId}/cancel`)
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(cancelAgainRes.status, 400);

    // Rebooking the cancelled slot by another patient -> 201
    const futureDate = getFutureDateString(3);
    const rebookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${secondPatientToken}`)
      .send({
        doctorId: availableDoctor._id.toString(),
        date: futureDate,
        timeSlot: '10:00',
        visitType: 'in-person',
      });
    assert.equal(rebookRes.status, 201);
    assert.equal(rebookRes.body.appointment.fee, 500);

    const newId = rebookRes.body.appointment._id;

    // Another doctor must get 403 when updating status of primaryDoctor's appointment
    const wrongDocStatusRes = await request(app)
      .patch(`/api/v1/appointments/${newId}/status`)
      .set('Authorization', `Bearer ${otherDoctorToken}`)
      .send({});
    assert.equal(wrongDocStatusRes.status, 403);

    // Skipped transition -> 400
    const skipRes = await request(app)
      .patch(`/api/v1/appointments/${newId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ status: 'completed' });
    assert.equal(skipRes.status, 400);

    const step1 = await request(app)
      .patch(`/api/v1/appointments/${newId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({});
    assert.equal(step1.status, 200);
    assert.equal(step1.body.appointment.status, 'checked-in');

    const step2 = await request(app)
      .patch(`/api/v1/appointments/${newId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ status: 'in-consultation' });
    assert.equal(step2.status, 200);
    assert.equal(step2.body.appointment.status, 'in-consultation');

    const step3 = await request(app)
      .patch(`/api/v1/appointments/${newId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({});
    assert.equal(step3.status, 200);
    assert.equal(step3.body.appointment.status, 'completed');

    const step4 = await request(app)
      .patch(`/api/v1/appointments/${newId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({});
    assert.equal(step4.status, 400);

    // Doctor can view their own schedule for a specific date via GET /api/v1/appointments/doctor?date=YYYY-MM-DD
    const docScheduleRes = await request(app)
      .get(`/api/v1/appointments/doctor?date=${futureDate}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    assert.equal(docScheduleRes.status, 200);
    assert.ok(docScheduleRes.body.appointments.length >= 1);
    assert.ok(docScheduleRes.body.appointments[0].patientId.name);

    // Invalid date query param on /appointments/doctor returns 400
    const badScheduleDate = await request(app)
      .get('/api/v1/appointments/doctor?date=not-a-date')
      .set('Authorization', `Bearer ${doctorToken}`);
    assert.equal(badScheduleDate.status, 400);

    // Patient can reschedule a booked appointment via PATCH /appointments/:id/reschedule
    const editableBook = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId: availableDoctor._id.toString(),
        date: futureDate,
        timeSlot: '12:00',
        visitType: 'in-person',
      });
    assert.equal(editableBook.status, 201);
    assert.equal(editableBook.body.appointment.fee, 500);

    // Reschedule into an already-occupied slot (10:00) -> 409
    const rescheduleClash = await request(app)
      .patch(`/api/v1/appointments/${editableBook.body.appointment._id}/reschedule`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        date: futureDate,
        timeSlot: '10:00',
        visitType: 'in-person',
      });
    assert.equal(rescheduleClash.status, 409);

    const editRes = await request(app)
      .patch(`/api/v1/appointments/${editableBook.body.appointment._id}/reschedule`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        date: futureDate,
        timeSlot: '12:30',
        visitType: 'video',
      });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.appointment.timeSlot, '12:30');
    assert.equal(editRes.body.appointment.visitType, 'video');
    assert.equal(editRes.body.appointment.fee, 400);

    // Notifications created from appointment-booked event for patient and doctor
    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.body.unreadCount >= 1);
    assert.ok(notifRes.body.notifications.length >= 1);

    const markReadRes = await request(app)
      .patch('/api/v1/notifications/read')
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(markReadRes.status, 200);
    assert.equal(markReadRes.body.unreadCount, 0);
  });

  it('POST /api/v1/auth/register-doctor creates a doctor user and linked Doctor profile', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register-doctor')
      .send({
        name: 'Dr. Kavita Rao',
        email: 'kavita@test.com',
        password: 'Password@123',
        phone: '9898989898',
        specialization: 'Pediatrics',
        consultationFee: 600,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'doctor');
    assert.equal(res.body.user.password, undefined);
    assert.equal(res.body.doctor.specialization, 'Pediatrics');
    assert.equal(res.body.doctor.consultationFee, 600);
    assert.equal(res.body.doctor.userId, res.body.user.id);
  });

  it('Returns structured 404 and CastError 400 without stack trace', async () => {
    const notFoundRes = await request(app).get('/api/v1/unknown-route');
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.success, false);
    assert.equal(notFoundRes.body.stack, undefined);

    const castErrRes = await request(app)
      .patch('/api/v1/appointments/bad-id/cancel')
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(castErrRes.status, 400);
    assert.equal(castErrRes.body.success, false);
    assert.equal(castErrRes.body.stack, undefined);
  });
});
