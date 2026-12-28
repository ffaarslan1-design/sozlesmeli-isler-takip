(function () {
  'use strict';

  const listeners = new Map();

  function on(eventName, handler) {
    if (typeof eventName !== 'string' || typeof handler !== 'function') {
      return () => {};
    }

    if (!listeners.has(eventName)) {
      listeners.set(eventName, new Set());
    }

    const bucket = listeners.get(eventName);
    bucket.add(handler);

    return () => off(eventName, handler);
  }

  function once(eventName, handler) {
    const unsubscribe = on(eventName, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  function off(eventName, handler) {
    const bucket = listeners.get(eventName);
    if (!bucket) return;
    bucket.delete(handler);
    if (bucket.size === 0) listeners.delete(eventName);
  }

  function emit(eventName, payload = {}) {
    const bucket = listeners.get(eventName);
    if (!bucket || bucket.size === 0) return;

    const eventData = {
      type: eventName,
      timestamp: new Date().toISOString(),
      ...payload
    };

    bucket.forEach((handler) => {
      try {
        handler(eventData);
      } catch (err) {
        console.error(`[KKYBus] "${eventName}" dinleyicisinde hata:`, err);
      }
    });
  }

  window.KKYBus = Object.freeze({
    on,
    once,
    off,
    emit
  });
})();
