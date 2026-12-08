const Doctor = require('../models/Doctor');
const { cache, DOCTORS_CACHE_KEY } = require('../utils/cache');

async function getDoctors(req, res, next) {
  try {
    const cachedDoctors = cache.get(DOCTORS_CACHE_KEY);
    if (cachedDoctors) {
      res.set('X-Cache', 'HIT');
      return res.status(200).json({
        success: true,
        count: cachedDoctors.length,
        doctors: cachedDoctors,
      });
    }

    const doctors = await Doctor.find().sort({ name: 1 }).lean();
    cache.set(DOCTORS_CACHE_KEY, doctors);

    res.set('X-Cache', 'MISS');
    return res.status(200).json({
      success: true,
      count: doctors.length,
      doctors,
    });
  } catch (err) {
    return next(err);
  }
}

async function toggleDoctorAvailability(req, res, next) {
  try {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
      });
    }

    if (!doctor.userId || doctor.userId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only update your own availability',
      });
    }

    if (req.body && typeof req.body.isAvailable === 'boolean') {
      doctor.isAvailable = req.body.isAvailable;
    } else {
      doctor.isAvailable = !doctor.isAvailable;
    }

    await doctor.save();
    cache.del(DOCTORS_CACHE_KEY);

    return res.status(200).json({
      success: true,
      message: `Doctor availability updated to ${doctor.isAvailable}`,
      doctor,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDoctors,
  toggleDoctorAvailability,
};
