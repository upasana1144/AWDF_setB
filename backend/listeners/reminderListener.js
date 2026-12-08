const appointmentEvents = require('../events/appointmentEvents');
const { addNotification } = require('../utils/notificationsStore');

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function registerReminderListener() {
  // Prevent duplicate registrations if imported more than once
  if (appointmentEvents.listenerCount('appointment-booked') > 0) {
    return;
  }

  appointmentEvents.on('appointment-booked', async (payload) => {
    try {
      const {
        appointmentNo,
        doctorName,
        date,
        timeSlot,
        patientId,
        doctorUserId,
      } = payload || {};
      const formattedDate =
        date instanceof Date ? date.toISOString().slice(0, 10) : String(date);

      if (patientId) {
        addNotification(patientId, {
          appointmentNo,
          message: `Booking ${appointmentNo} confirmed with ${doctorName} on ${formattedDate} at ${timeSlot}.`,
        });
      }

      if (doctorUserId) {
        addNotification(doctorUserId, {
          appointmentNo,
          message: `New appointment ${appointmentNo} booked for ${formattedDate} at ${timeSlot}.`,
        });
      }

      console.log(
        `[REMINDER] start | ${new Date().toISOString()} | ${appointmentNo} | ${doctorName} | ${formattedDate} ${timeSlot}`
      );

      // Simulate 2-second asynchronous SMS gateway dispatch without blocking HTTP response
      await delay(2000);

      console.log(
        `[REMINDER] done  | ${new Date().toISOString()} | ${appointmentNo} | SMS reminder sent`
      );
    } catch (err) {
      console.error('[REMINDER] error | Failed to process SMS reminder:', err.message);
    }
  });
}

registerReminderListener();

module.exports = registerReminderListener;
