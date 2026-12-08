import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

const SPECIALIZATIONS = [
  'General Medicine',
  'Cardiology',
  'Dermatology',
  'Orthopedics',
  'Pediatrics',
  'Neurology',
  'ENT',
  'Gynecology',
];

export default function LoginPage() {
  const { token, role, sessionMessage, clearSessionMessage, login, logout } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [specialization, setSpecialization] = useState('General Medicine');
  const [consultationFee, setConsultationFee] = useState('500');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (token && role === 'doctor') {
      navigate('/doctor', { replace: true });
    } else if (token && role === 'patient') {
      navigate('/my-appointments', { replace: true });
    }
  }, [token, role, navigate]);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setSuccessMsg('');
    setFieldErrors({});
  }

  function validateFields() {
    const errs = {};
    if (mode !== 'login') {
      if (!name.trim()) {
        errs.name = 'Full name is required.';
      }
      if (!/^\d{10}$/.test(phone.trim())) {
        errs.phone = 'Enter a valid 10-digit phone number.';
      }
    }
    if (mode === 'register-doctor') {
      if (!specialization.trim()) {
        errs.specialization = 'Specialization is required.';
      }
      const feeNum = Number(consultationFee);
      if (Number.isNaN(feeNum) || feeNum < 100 || feeNum > 5000) {
        errs.consultationFee = 'Consultation fee must be between ₹100 and ₹5,000.';
      }
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    clearSessionMessage();

    if (!validateFields()) {
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register-patient') {
        await apiRequest('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
            phone: phone.trim(),
          }),
        });
        setSuccessMsg('Patient account registered. Please sign in.');
        setMode('login');
        setPassword('');
        setFieldErrors({});
      } else if (mode === 'register-doctor') {
        await apiRequest('/auth/register-doctor', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
            phone: phone.trim(),
            specialization: specialization.trim(),
            consultationFee: Number(consultationFee),
          }),
        });
        setSuccessMsg('Doctor account & clinic profile created. Please sign in.');
        setMode('login');
        setPassword('');
        setFieldErrors({});
      } else {
        const data = await apiRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        login(data.user, data.token);
        if (data.user?.role === 'doctor') {
          navigate('/doctor');
        } else if (data.user?.role === 'patient') {
          navigate('/my-appointments');
        }
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  if (token && role !== 'doctor' && role !== 'patient') {
    return (
      <div className="auth-wrapper">
        <div className="panel">
          <h1>Signed In</h1>
          <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
            You are signed in with role <strong>{role || 'unknown'}</strong>, which has no dedicated dashboard view.
          </p>
          <button type="button" className="btn btn-outline" onClick={() => logout()}>
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrapper">
      <div className="panel">
        <div className="page-header" style={{ marginBottom: '1rem' }}>
          <div>
            <h1>
              {mode === 'login'
                ? 'Sign In to MediSlot'
                : mode === 'register-doctor'
                ? 'Doctor Registration'
                : 'Patient Registration'}
            </h1>
            <p className="page-subtitle">
              {mode === 'register-doctor'
                ? 'Create your doctor account to manage consultations and availability.'
                : 'Book clinic & video consultations with real-time slot confirmation.'}
            </p>
          </div>
        </div>

        <div className="tab-row tab-row-3" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register-patient'}
            className={`tab-btn ${mode === 'register-patient' ? 'active' : ''}`}
            onClick={() => switchMode('register-patient')}
          >
            Patient Sign Up
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register-doctor'}
            className={`tab-btn ${mode === 'register-doctor' ? 'active' : ''}`}
            onClick={() => switchMode('register-doctor')}
          >
            Doctor Sign Up
          </button>
        </div>

        {sessionMessage && (
          <div className="alert alert-error" role="alert">
            {sessionMessage}
          </div>
        )}
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="alert alert-success" role="status">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          {mode !== 'login' && (
            <>
              <div className="form-group">
                <label htmlFor="name">
                  {mode === 'register-doctor' ? 'Doctor Full Name' : 'Full Name'}
                </label>
                <input
                  id="name"
                  type="text"
                  className="form-control"
                  placeholder={mode === 'register-doctor' ? 'Dr. Kavita Rao' : 'Aarav Mehta'}
                  value={name}
                  aria-invalid={Boolean(fieldErrors.name)}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
                  }}
                />
                {fieldErrors.name && (
                  <span className="field-error" role="alert">
                    {fieldErrors.name}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="phone">Phone (10 digits)</label>
                <input
                  id="phone"
                  type="tel"
                  className="form-control"
                  placeholder="9876543210"
                  value={phone}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
                  }}
                />
                {fieldErrors.phone && (
                  <span className="field-error" role="alert">
                    {fieldErrors.phone}
                  </span>
                )}
              </div>
            </>
          )}

          {mode === 'register-doctor' && (
            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="specialization">Specialization</label>
                <select
                  id="specialization"
                  className="form-control"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                >
                  {SPECIALIZATIONS.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
                {fieldErrors.specialization && (
                  <span className="field-error" role="alert">
                    {fieldErrors.specialization}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="consultationFee">Fee (₹100 – ₹5,000)</label>
                <input
                  id="consultationFee"
                  type="number"
                  min={100}
                  max={5000}
                  step={50}
                  className="form-control"
                  value={consultationFee}
                  aria-invalid={Boolean(fieldErrors.consultationFee)}
                  onChange={(e) => {
                    setConsultationFee(e.target.value);
                    if (fieldErrors.consultationFee) {
                      setFieldErrors((p) => ({ ...p, consultationFee: '' }));
                    }
                  }}
                />
                {fieldErrors.consultationFee && (
                  <span className="field-error" role="alert">
                    {fieldErrors.consultationFee}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              className="form-control"
              placeholder="you@example.com"
              value={email}
              aria-invalid={Boolean(fieldErrors.email)}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
              }}
            />
            {fieldErrors.email && (
              <span className="field-error" role="alert">
                {fieldErrors.email}
              </span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="password-field">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                className="form-control"
                placeholder="Minimum 6 characters"
                value={password}
                aria-invalid={Boolean(fieldErrors.password)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                }}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {fieldErrors.password && (
              <span className="field-error" role="alert">
                {fieldErrors.password}
              </span>
            )}
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading
              ? 'Please wait…'
              : mode === 'login'
              ? 'Login'
              : mode === 'register-doctor'
              ? 'Register Doctor'
              : 'Create Patient Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
