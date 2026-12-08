const NodeCache = require('node-cache');

const DOCTORS_CACHE_KEY = 'doctors:all';

// In-memory cache with 60-second TTL for GET /api/v1/doctors
const cache = new NodeCache({ stdTTL: 60, checkperiod: 15 });

module.exports = {
  cache,
  DOCTORS_CACHE_KEY,
};
