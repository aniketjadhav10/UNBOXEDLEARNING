// src/pwa/registerServiceWorker.ts — registers the service worker and reports
// back an already-waiting worker (an update ready to activate).
export function registerServiceWorker(onUpdateWaiting: (reg: ServiceWorkerRegistration) => void) {
  if (!('serviceWorker' in navigator)) return;
  if (process.env.NODE_ENV !== 'production') {
    // A worker installed by a previous production run also controls localhost.
    void navigator.serviceWorker.getRegistrations().then(async (registrations) => {
      for (const registration of registrations) {
        const worker = registration.active ?? registration.waiting;
        if (worker && new URL(worker.scriptURL).pathname === '/sw.js') await registration.unregister();
      }
      for (const key of await caches.keys()) {
        if (key.startsWith('unboxed-')) await caches.delete(key);
      }
    }).catch(console.warn);
    return;
  }

  const doRegister = async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js');

      if (registration.waiting && registration.active) {
        onUpdateWaiting(registration);
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && registration.active) {
            onUpdateWaiting(registration);
          }
        });
      });
    } catch (error) {
      console.warn('Service worker registration failed', error);
    }
  };

  // By the time this client-component effect runs (post-hydration), the
  // window `load` event has often already fired — don't wait for an event
  // that already passed.
  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister);
  }
}
