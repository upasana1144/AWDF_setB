require('dotenv').config();
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Doctor = require('./models/Doctor');
const User = require('./models/User');

const SEED_DOCTORS = [
  {
    name: 'Dr. Ananya Sharma',
    email: 'doctor@medislot.local',
    phone: '9876543210',
    specialization: 'Cardiology',
    consultationFee: 500,
    isAvailable: true,
  },
  {
    name: 'Dr. Vikram Patel',
    email: 'vikram@medislot.local',
    phone: '9876543211',
    specialization: 'Orthopedics',
    consultationFee: 700,
    isAvailable: true,
  },
  {
    name: 'Dr. Meera Nair',
    email: 'meera@medislot.local',
    phone: '9876543212',
    specialization: 'Dermatology',
    consultationFee: 450,
    isAvailable: true,
  },
  {
    name: 'Dr. Rajesh Kulkarni',
    email: 'rajesh@medislot.local',
    phone: '9876543213',
    specialization: 'Neurology',
    consultationFee: 900,
    isAvailable: false,
  },
];

async function seedDatabase() {
  try {
    await connectDB();
    await Promise.all([
      User.syncIndexes(),
      Doctor.syncIndexes(),
      require('./models/Appointment').syncIndexes(),
    ]);

    const doctorPasswordHash = await bcrypt.hash('Doctor@123', 10);

    for (const docData of SEED_DOCTORS) {
      let doctorUser = await User.findOne({ email: docData.email });
      if (!doctorUser) {
        doctorUser = await User.create({
          name: docData.name,
          email: docData.email,
          password: doctorPasswordHash,
          phone: docData.phone,
          role: 'doctor',
        });
      }

      await Doctor.findOneAndUpdate(
        { name: docData.name },
        {
          $set: {
            userId: doctorUser._id,
            name: docData.name,
            specialization: docData.specialization,
            consultationFee: docData.consultationFee,
            isAvailable: docData.isAvailable,
          },
        },
        { upsert: true, new: true, runValidators: true }
      );
    }

    const patientEmail = 'patient@medislot.local';
    const existingPatient = await User.findOne({ email: patientEmail });
    if (!existingPatient) {
      const patientHash = await bcrypt.hash('Patient@123', 10);
      await User.create({
        name: 'Aarav Mehta',
        email: patientEmail,
        password: patientHash,
        phone: '9123456789',
        role: 'patient',
      });
    }

    const allDoctors = await Doctor.find().sort({ name: 1 }).lean();
    console.log(`Seeded ${allDoctors.length} doctors (each linked to a doctor User):`);
    allDoctors.forEach((d) => {
      console.log(
        ` - ${d.name} (${d.specialization}) | Fee: INR ${d.consultationFee} | Available: ${d.isAvailable}`
      );
    });
    console.log(
      'Seeded demo users: doctor@medislot.local (role: doctor), patient@medislot.local (role: patient)'
    );
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

seedDatabase();
