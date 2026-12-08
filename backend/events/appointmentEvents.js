const EventEmitter = require('events');

class AppointmentEvents extends EventEmitter {}

// Single shared EventEmitter instance across the application
const appointmentEvents = new AppointmentEvents();

module.exports = appointmentEvents;
