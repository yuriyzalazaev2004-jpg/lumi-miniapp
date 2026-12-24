// A single client-side writer avoids a late HTTP response restoring an obsolete queue.
// This also combines task reminders and savings reminders before replacement.
export function createReminderQueue(send, notify = () => {}) {
  let desired = null, sent = '', lastResult = null, running = false, stopped = false;
  async function drain() {
    if (running || stopped) return;
    running = true;
    try {
      while (desired && desired.version !== sent && !stopped) {
        const snapshot = desired;
        try {
          const result = await send(snapshot);
          sent = snapshot.version;
          lastResult = result;
          if (!stopped && desired?.version === snapshot.version) notify(null, result, snapshot);
        } catch (error) {
          if (!stopped && desired?.version === snapshot.version) { notify(error, null, snapshot); break; }
          // A newer requested state must still be sent after an old failed request.
        }
      }
    } finally { running = false; }
  }
  return {
    publish(value) { desired = value; if(value.version===sent&&!stopped){notify(null,lastResult,value);return Promise.resolve();} return drain(); },
    pause() { desired = null; },
    stop() { stopped = true; desired = null; },
  };
}
