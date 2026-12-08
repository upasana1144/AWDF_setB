const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const { cache, DOCTORS_CACHE_KEY } = require('../utils/cache');

async function register(req, res, next) {
  try {
    const { name, email, password, phone } = req.body || {};

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password is required and must be at least 6 characters long',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Role is always forced to 'patient' regardless of client payload
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      phone,
      role: 'patient',
    });

    return res.status(201).json({
      success: true,
      message: 'Patient registered successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function registerDoctor(req, res, next) {
  try {
    const { name, email, password, phone, specialization, consultationFee } =
      req.body || {};

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password is required and must be at least 6 characters long',
      });
    }

    if (!specialization || typeof specialization !== 'string' || !specialization.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Specialization is required',
      });
    }

    const numericFee = Number(consultationFee);
    if (Number.isNaN(numericFee) || numericFee < 100 || numericFee > 5000) {
      return res.status(400).json({
        success: false,
        message: 'Consultation fee must be between 100 and 5000',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      phone,
      role: 'doctor',
    });

    let doctor;
    try {
      doctor = await Doctor.create({
        userId: user._id,
        name: user.name,
        specialization: specialization.trim(),
        consultationFee: numericFee,
        isAvailable: true,
      });
    } catch (docErr) {
      await User.findByIdAndDelete(user._id).catch(() => {});
      return next(docErr);
    }

    cache.del(DOCTORS_CACHE_KEY);

    return res.status(201).json({
      success: true,
      message: 'Doctor registered successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
      doctor,
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const user = await User.findOne({
      email: String(email).toLowerCase().trim(),
    }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const token = jwt.sign(
      { id: user._id.toString(), role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    return res.status(200).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  registerDoctor,
  login,
};
