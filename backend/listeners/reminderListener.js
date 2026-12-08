const appointmentEvents = require('../events/appointmentEvents');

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
      const { appointmentNo, doctorName, date, timeSlot } = payload || {};
      const formattedDate =
        date instanceof Date ? date.toISOString().slice(0, 10) : String(date);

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
