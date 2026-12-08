# MediSlot (Set B) – Postman Testing Guide & Report Evidence Checklist

## 1. Postman Testing Sequence (All 8 Endpoints)

Set a Postman Environment variable `baseUrl = http://localhost:5000/api/v1`.

1. **Register a Patient (`POST {{baseUrl}}/auth/register`)**
   - Body (`raw` JSON):
     ```json
     {
       "name": "Aarav Mehta",
       "email": "aarav.exam@medislot.local",
       "password": "Password@123",
       "phone": "9876501234",
       "role": "doctor"
     }
     ```
   - Expected: `201 Created` with `user.role === "patient"` (client-sent `"doctor"` ignored) and no `password` field.
   - Re-run the exact same request to observe `409 Conflict` (duplicate email `11000`).
   - Send `"phone": "123"` to observe Mongoose `ValidationError` -> `400 Bad Request` with `errors` array.

2. **Login as Patient (`POST {{baseUrl}}/auth/login`)**
   - Body (`raw` JSON):
     ```json
     {
       "email": "aarav.exam@medislot.local",
       "password": "Password@123"
     }
     ```
   - Expected: `200 OK` with `token` (1h JWT). Save `token` as `{{patientToken}}`.

3. **List Doctors – Cache MISS then HIT (`GET {{baseUrl}}/doctors`)**
   - Call `GET {{baseUrl}}/doctors` 3 times.
   - Expected: `200 OK`. First response header `X-Cache: MISS`, subsequent responses within 60s have `X-Cache: HIT`.
   - Copy an available doctor's `_id` (e.g., Dr. Ananya Sharma, ₹500) into `{{doctorId}}`.
   - Copy the unavailable doctor's `_id` (Dr. Rajesh Kulkarni) into `{{unavailableDoctorId}}`.

4. **Book Appointment (`POST {{baseUrl}}/appointments`)**
   - Authorization: `Bearer Token` -> `{{patientToken}}`
   - Body (`raw` JSON):
     ```json
     {
       "doctorId": "{{doctorId}}",
       "date": "2026-12-15",
       "timeSlot": "10:00",
       "visitType": "video",
       "fee": 1
     }
     ```
   - Expected: `201 Created`, server computes `fee: 400` (80% of 500), generates `MS...` `appointmentNo`. Save `_id` into `{{appointmentId}}`.
   - Check backend terminal: `requestLogger` logs `[POST] [/api/v1/appointments] [201]` BEFORE `[REMINDER] done` (~2 seconds later).
   - **Screenshot #2**: Capture Postman showing `201 Created`.
   - **Screenshot #6**: Capture backend console showing `POST /api/v1/appointments` logged before `[REMINDER] done`.

5. **Double-Booking Clash (`POST {{baseUrl}}/appointments`)**
   - Send the exact same `doctorId`, `date`, and `timeSlot` again (with the same or second patient token).
   - Expected: `409 Conflict` (`Selected slot is already booked for this doctor`).
   - **Screenshot #3**: Capture Postman showing `409 Conflict`.

6. **Get My Appointments (`GET {{baseUrl}}/appointments/my`)**
   - Authorization: `Bearer Token` -> `{{patientToken}}`
   - Expected: `200 OK` with `doctorId` populated (`name`, `specialization`) sorted newest-first.

7. **Cancel Own Appointment (`PATCH {{baseUrl}}/appointments/{{appointmentId}}/cancel`)**
   - Authorization: `Bearer Token` -> `{{patientToken}}`
   - Expected: `200 OK` with `status: "cancelled"`.
   - Test with a different patient's token -> `403 Forbidden`.
   - Re-book the same `(doctorId, date, timeSlot)` -> `201 Created` (cancelled slot is free again!). Save new `_id` as `{{activeAppointmentId}}`.

8. **Login as Doctor (`POST {{baseUrl}}/auth/login`)**
   - Seeded doctor credentials: `doctor@medislot.local` / `Doctor@123`. Save `token` as `{{doctorToken}}`.

9. **Toggle Doctor Availability & Invalidate Cache (`PATCH {{baseUrl}}/doctors/{{unavailableDoctorId}}`)**
   - Authorization: `Bearer Token` -> `{{doctorToken}}`
   - Body: `{}`
   - Expected: `200 OK`, `isAvailable` flipped, cache key `doctors:all` deleted.
   - Immediately call `GET {{baseUrl}}/doctors` -> `X-Cache: MISS`! Call again -> `X-Cache: HIT`!
   - **Screenshot #5**: Capture Postman response headers showing `X-Cache: MISS` and `X-Cache: HIT`.

10. **Sequential Status Update (`PATCH {{baseUrl}}/appointments/{{activeAppointmentId}}/status`)**
    - Authorization: `Bearer Token` -> `{{doctorToken}}`
    - Test invalid skip `{ "status": "completed" }` -> `400 Bad Request`.
    - Call sequentially with `{}` 3 times: `booked` -> `checked-in` -> `in-consultation` -> `completed` (`200 OK` each).
    - Call a 4th time -> `400 Bad Request`.

11. **Error Handling Checks**
    - `GET {{baseUrl}}/unknown` -> `404 Not Found` (`{ success: false, message }` with no stack trace).
    - `PATCH {{baseUrl}}/appointments/invalid-id/cancel` -> `400 Bad Request` (`CastError`).

---

## 2. Required Screenshots Checklist for `[RollNo]_SetB_Report.pdf`

1. **`MyAppointmentsPage` UI**: Showing `AppointmentCard`s with coloured status pill badges, `VIDEO` tag (on video visits), `DD/MM/YYYY` date, `Cancel` button (only on `booked`), and both Status + Visit Type dropdown filters.
2. **Postman `201 Created`**: `POST /api/v1/appointments` returning `201` with `appointmentNo` and server-computed `fee`.
3. **Postman `409 Conflict`**: Double-booking the same doctor/date/timeSlot returning `409`.
4. **Build Output + Network Slow 3G**:
   - Terminal output of `npm run build` showing separate `DoctorPanel-*.js` chunk.
   - Chrome DevTools Network tab throttled to **Slow 3G** proving `DoctorPanel-*.js` downloads only when navigating to `/doctor`.
5. **Postman `X-Cache` Headers**: Two Postman captures showing `X-Cache: MISS` then `X-Cache: HIT` on `GET /api/v1/doctors`.
6. **Backend Console Log**: Terminal output showing `[POST] [/api/v1/appointments] [201] [...]` logged *before* `[REMINDER] done`.
7. **MongoDB Compass / Atlas**: Showing a saved document in the `appointments` collection.
