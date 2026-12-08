# MediSlot – Clinic Appointment Booking System (ITUE301 Set B)

A full-stack MERN clinic appointment booking and visit-tracking platform built with **React (Vite + React Router)**, **Node.js + Express.js**, **MongoDB + Mongoose**, **JWT + bcrypt**, **node-cache**, and **Node.js EventEmitter**.

---

## Folder Structure

```text
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── app.js
│   ├── server.js
│   ├── seed.js
│   ├── package.json
│   ├── config/
│   │   ├── constants.js
│   │   └── db.js
│   ├── controllers/
│   │   ├── appointmentController.js
│   │   ├── authController.js
│   │   └── doctorController.js
│   ├── events/
│   │   └── appointmentEvents.js
│   ├── listeners/
│   │   └── reminderListener.js
│   ├── middleware/
│   │   ├── authGuard.js
│   │   ├── authorize.js
│   │   ├── errorHandler.js
│   │   ├── notFound.js
│   │   ├── requestLogger.js
│   │   └── validateAppointment.js
│   ├── models/
│   │   ├── Appointment.js
│   │   ├── Doctor.js
│   │   └── User.js
│   ├── routes/
│   │   ├── appointmentRoutes.js
│   │   ├── authRoutes.js
│   │   └── doctorRoutes.js
│   ├── tests/
│   │   └── api.test.js
│   └── utils/
│       └── cache.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        ├── context/
        │   └── AuthContext.jsx
        ├── services/
        │   └── api.js
        ├── components/
        │   ├── AppointmentCard.jsx
        │   ├── NavBar.jsx
        │   └── ProtectedRoute.jsx
        └── pages/
            ├── BookAppointmentPage.jsx
            ├── DoctorPanel.jsx
            ├── LoginPage.jsx
            └── MyAppointmentsPage.jsx
```

---

## Setup & Run Instructions

### 1. MongoDB Atlas Setup
1. Log in to [MongoDB Atlas](https://cloud.mongodb.com/) and create/select a cluster.
2. Create a database user with Read/Write access (`Database Access`).
3. Whitelist your current IP or `0.0.0.0/0` for exam testing (`Network Access`).
4. Click **Connect -> Drivers** and copy your SRV connection string (`mongodb+srv://...`), adding database name `/medislot` before `?retryWrites=true...`.

### 2. Backend Setup (`backend/`)
1. Navigate to the backend folder and install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Create `backend/.env` from `backend/.env.example`:
   ```env
   MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/medislot?retryWrites=true&w=majority
   JWT_SECRET=your_strong_jwt_secret_here
   PORT=5000
   ```
3. Seed the database (seeds 4 doctors including 1 unavailable doctor, plus demo `doctor` and `patient` test users):
   ```bash
   npm run seed
   ```
4. Start the backend server:
   ```bash
   node server.js
   # or
   npm start
   ```
5. Run backend integration tests:
   ```bash
   npm test
   ```

### 3. Frontend Setup (`frontend/`)
1. Navigate to the frontend folder and install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Create `frontend/.env` from `frontend/.env.example`:
   ```env
   VITE_API_URL=http://localhost:5000/api/v1
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Build production bundle:
   ```bash
   npm run build
   ```

---

## REST API Documentation (`/api/v1`)

| Method | Endpoint | Access | Purpose | Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Register a patient (`bcrypt` hash, `role` forced to `patient`) | `201`, `400`, `409` |
| `POST` | `/api/v1/auth/login` | Public | Verify credentials and issue 1h JWT (`id`, `role`) | `200`, `400`, `401` |
| `GET` | `/api/v1/doctors` | Public | List doctors with fees (`node-cache` 60s TTL, `X-Cache` header) | `200` |
| `PATCH` | `/api/v1/doctors/:id` | Doctor | Toggle `isAvailable` and invalidate `doctors:all` cache | `200`, `400`, `401`, `403`, `404` |
| `POST` | `/api/v1/appointments` | Patient | Book slot (server fee calc, clash check, emits `appointment-booked`) | `201`, `400`, `401`, `403`, `409` |
| `GET` | `/api/v1/appointments/my` | Patient | List logged-in patient's appointments sorted newest-first | `200`, `401`, `403` |
| `PATCH` | `/api/v1/appointments/:id/cancel` | Owner only | Cancel own `booked` appointment (frees slot for rebooking) | `200`, `400`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/appointments/:id/status` | Doctor | Advance status (`booked` → `checked-in` → `in-consultation` → `completed`) | `200`, `400`, `401`, `403`, `404` |

### Business Rules Implemented
- **Fee Rule**: `fee = doctor.consultationFee` for `in-person`, or `Math.round(doctor.consultationFee * 0.8)` (80% rounded to nearest rupee) for `video`. Server ignores any client-sent `fee`.
- **Allowed Time Slots**: `09:00`, `09:30`, `10:00`, `10:30`, `11:00`, `11:30`, `12:00`, `12:30`.
- **Atomic Double-Booking Prevention**: Explicit `findOne({ doctorId, date, timeSlot, status: { $ne: 'cancelled' } })` plus a compound partial unique index `{ doctorId: 1, date: 1, timeSlot: 1 }` where `status` is active (`booked`, `checked-in`, `in-consultation`, `completed`), returning `409` on clash while allowing rebooking after cancellation.

---

## Richardson Maturity Model Justification

This API reaches **Level 2** of the Richardson Maturity Model because it exposes resource-oriented URIs (`/api/v1/doctors`, `/api/v1/appointments/my`) using distinct HTTP verbs (`GET`, `POST`, `PATCH`) matching their semantics. It also returns accurate, protocol-level HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`), while stopping short of Level 3 since responses do not embed HATEOAS hypermedia control links.

---

## Task 2: Lazy Loading Bundle-Size Comparison

Measured directly from `npm run build` (`vite build`) output before and after switching `DoctorPanel` to `React.lazy` + `Suspense`:

| Build State | Main JS Bundle (`index-*.js`) | Gzip Size | Lazy Chunk (`DoctorPanel-*.js`) |
|---|---|---|---|
| **Before lazy loading** | `181.22 kB` | `58.03 kB` | None (bundled in main JS) |
| **After lazy loading** | `179.14 kB` | `57.86 kB` | `3.40 kB` (`1.34 kB` gzip) |

---

## Task 5: Cache Response-Time Measurements (`GET /api/v1/doctors`)

Measured over local HTTP against MongoDB (`127.0.0.1:27017`) using `node-cache` (`stdTTL: 60`, key `doctors:all`):

| Trial | `X-Cache: MISS` (ms) | `X-Cache: HIT` (ms) |
|---|---|---|
| Run 1 | `52.14` | `2.69` |
| Run 2 | `7.21` | `2.71` |
| Run 3 | `8.89` | `2.21` |
| **Average** | **`22.75 ms`** | **`2.54 ms`** |

*(Note: When running against remote MongoDB Atlas in Postman, MISS times include cloud network latency and will be significantly higher than in-memory HIT times.)*

**Interpretation**: Serving `GET /api/v1/doctors` from in-memory `node-cache` cuts average response time by nearly 9x (`22.75 ms` down to `2.54 ms`) because the server skips MongoDB query execution, network round-trips, and document serialization on every cache hit.

---

## Task 5: Multi-Instance Scaling Analysis (3 Backend Instances)

Running 3 backend instances behind a load balancer breaks stateful in-memory patterns: each instance holds an isolated `node-cache` (so `PATCH /doctors/:id` on Instance A leaves stale data cached on B and C), the in-process `EventEmitter` only triggers reminders inside the handling process (losing jobs if it crashes and preventing cross-instance retry/monitoring), and concurrent `findOne` slot-clash checks on two instances can both pass simultaneously before either writes. To maintain **stateless service design**, replace `node-cache` with a shared **Redis** cache, replace the in-process `EventEmitter` with a durable message queue (**BullMQ/Redis** or **RabbitMQ**) processed by worker consumers, and enforce atomic uniqueness in **MongoDB** using the partial unique compound index on `{ doctorId, date, timeSlot }`.
