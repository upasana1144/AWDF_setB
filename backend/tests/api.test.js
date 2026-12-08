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
  let availableDoctor;
  let unavailableDoctor;
  let bookedAppointmentId;
  let bookedAppointmentNo;

  before(async () => {
    await connectDB(TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
    await Appointment.syncIndexes();
    cache.flushAll();

    const doctors = await Doctor.insertMany([
      {
        name: 'Dr. Ananya Sharma',
        specialization: 'Cardiology',
        consultationFee: 500,
        isAvailable: true,
      },
      {
        name: 'Dr. Vikram Patel',
        specialization: 'Orthopedics',
        consultationFee: 700,
        isAvailable: true,
      },
      {
        name: 'Dr. Rajesh Kulkarni',
        specialization: 'Neurology',
        consultationFee: 900,
        isAvailable: false,
      },
    ]);

    availableDoctor = doctors[0];
    unavailableDoctor = doctors[2];

    const docPassword = await bcrypt.hash('Doctor@123', 10);
    await User.create({
      name: 'Dr. Ananya Sharma',
      email: 'doctor@test.com',
      password: docPassword,
      phone: '9876543210',
      role: 'doctor',
    });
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
        role: 'doctor', // must be ignored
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

  it('POST /api/v1/auth/login issues JWT for patient and doctor without exposing password hash', async () => {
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
  });

  it('GET /api/v1/doctors returns X-Cache MISS then HIT and PATCH /doctors/:id invalidates cache', async () => {
    cache.del(DOCTORS_CACHE_KEY);

    const missRes = await request(app).get('/api/v1/doctors');
    assert.equal(missRes.status, 200);
    assert.equal(missRes.headers['x-cache'], 'MISS');
    assert.equal(missRes.body.doctors.length, 3);

    const hitRes = await request(app).get('/api/v1/doctors');
    assert.equal(hitRes.status, 200);
    assert.equal(hitRes.headers['x-cache'], 'HIT');

    // Patient must get 403 when trying to toggle doctor availability
    const forbiddenRes = await request(app)
      .patch(`/api/v1/doctors/${unavailableDoctor._id}`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({});
    assert.equal(forbiddenRes.status, 403);

    // Doctor toggles availability -> cache invalidated
    const toggleRes = await request(app)
      .patch(`/api/v1/doctors/${unavailableDoctor._id}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({});
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.doctor.isAvailable, true);

    const afterInvalidateRes = await request(app).get('/api/v1/doctors');
    assert.equal(afterInvalidateRes.headers['x-cache'], 'MISS');

    // Toggle back to unavailable for appointment booking validation test
    await request(app)
      .patch(`/api/v1/doctors/${unavailableDoctor._id}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ isAvailable: false });
  });

  it('POST /api/v1/appointments validates input before DB, computes video fee (80%), emits event without blocking 201', async () => {
    const futureDate = getFutureDateString(3);

    // Missing token -> 401
    const unauthRes = await request(app).post('/api/v1/appointments').send({});
    assert.equal(unauthRes.status, 401);

    // Invalid ObjectId / past date / invalid slot -> 400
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
        fee: 1, // client-supplied fee must be ignored
      });
    const durationMs = Date.now() - startMs;

    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.body.appointment.fee, 400); // 80% of 500
    assert.match(bookRes.body.appointment.appointmentNo, /^MS\d+/);
    assert.ok(durationMs < 1500, `Expected non-blocking <1500ms, got ${durationMs}ms`);
    assert.ok(eventPayload);
    assert.equal(eventPayload.appointmentNo, bookRes.body.appointment.appointmentNo);

    bookedAppointmentId = bookRes.body.appointment._id;
    bookedAppointmentNo = bookRes.body.appointment.appointmentNo;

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
      doctorId: availableDoctor._id.toString(),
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

  it('GET /api/v1/appointments/my populates doctorId and supports cancel + rebooking cancelled slot', async () => {
    const myRes = await request(app)
      .get('/api/v1/appointments/my')
      .set('Authorization', `Bearer ${patientToken}`);

    assert.equal(myRes.status, 200);
    assert.ok(myRes.body.appointments.length >= 2);
    const first = myRes.body.appointments[0];
    assert.ok(first.doctorId.name);
    assert.ok(first.doctorId.specialization);

    // Non-owner cannot cancel -> 403
    const otherCancelRes = await request(app)
      .patch(`/api/v1/appointments/${bookedAppointmentId}/cancel`)
      .set('Authorization', `Bearer ${secondPatientToken}`);
    assert.equal(otherCancelRes.status, 403);

    // Owner cancels -> 200
    const cancelRes = await request(app)
      .patch(`/api/v1/appointments/${bookedAppointmentId}/cancel`)
      .set('Authorization', `Bearer ${patientToken}`);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.appointment.status, 'cancelled');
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

    // Doctor sequential status updates: booked -> checked-in -> in-consultation -> completed
    const newId = rebookRes.body.appointment._id;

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

    // Beyond completed -> 400
    const step4 = await request(app)
      .patch(`/api/v1/appointments/${newId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({});
    assert.equal(step4.status, 400);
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
