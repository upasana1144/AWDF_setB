const mongoose = require('mongoose');

async function connectDB(uri = process.env.MONGO_URI || process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not defined in environment variables');
  }

  const conn = await mongoose.connect(uri);
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

module.exports = connectDB;
