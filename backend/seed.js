require('dotenv').config();
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Doctor = require('./models/Doctor');
const User = require('./models/User');

const SEED_DOCTORS = [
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
    name: 'Dr. Meera Nair',
    specialization: 'Dermatology',
    consultationFee: 450,
    isAvailable: true,
  },
  {
    name: 'Dr. Rajesh Kulkarni',
    specialization: 'Neurology',
    consultationFee: 900,
    isAvailable: false,
  },
];

async function seedDatabase() {
  try {
    await connectDB();

    for (const docData of SEED_DOCTORS) {
      await Doctor.findOneAndUpdate(
        { name: docData.name },
        { $set: docData },
        { upsert: true, new: true, runValidators: true }
      );
    }

    const demoAccounts = [
      {
        name: 'Dr. Ananya Sharma',
        email: 'doctor@medislot.local',
        passwordPlain: 'Doctor@123',
        phone: '9876543210',
        role: 'doctor',
      },
      {
        name: 'Aarav Mehta',
        email: 'patient@medislot.local',
        passwordPlain: 'Patient@123',
        phone: '9123456789',
        role: 'patient',
      },
    ];

    for (const account of demoAccounts) {
      const existing = await User.findOne({ email: account.email });
      if (!existing) {
        const hashedPassword = await bcrypt.hash(account.passwordPlain, 10);
        await User.create({
          name: account.name,
          email: account.email,
          password: hashedPassword,
          phone: account.phone,
          role: account.role,
        });
      }
    }

    const allDoctors = await Doctor.find().sort({ name: 1 }).lean();
    console.log(`Seeded ${allDoctors.length} doctors:`);
    allDoctors.forEach((d) => {
      console.log(
        ` - ${d.name} (${d.specialization}) | Fee: INR ${d.consultationFee} | Available: ${d.isAvailable}`
      );
    });
    console.log('Seeded demo users: doctor@medislot.local (role: doctor), patient@medislot.local (role: patient)');
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

seedDatabase();
