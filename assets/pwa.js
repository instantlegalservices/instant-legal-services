(() => {

  function redirectOldAdmin() {

    if (
      location.pathname.endsWith("/portal.html") &&
      location.hash === "#admin"
    ) {

      location.replace("/admin.html");
      return true;

    }

    return false;
  }

  if (redirectOldAdmin()) return;

  window.addEventListener(
    "hashchange",
    redirectOldAdmin
  );

  let deferred = null;

  window.addEventListener(
    "beforeinstallprompt",
    event => {

      event.preventDefault();

      deferred = event;

      const button =
        document.querySelector("[data-install-app]");

      if (button) {
        button.hidden = false;
      }

    }
  );

  document.addEventListener(
    "click",
    async event => {

      const button =
        event.target.closest("[data-install-app]");

      if (!button) return;

      if (deferred) {
        deferred.prompt();

        await deferred.userChoice;

        deferred = null;
        button.hidden = true;
        return;
      }

      /*
        Keep the install entry point available even when the
        browser does not expose beforeinstallprompt (notably
        iOS Safari and some desktop/mobile browser states).
        Give platform-specific manual installation guidance.
      */
      const ua = navigator.userAgent || "";
      const isIOS = /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isAndroid = /Android/i.test(ua);

      if (isIOS) {
        window.alert("To install ILS: tap Share in Safari, then choose “Add to Home Screen”.");
      } else if (isAndroid) {
        window.alert("To install ILS: open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.");
      } else {
        window.alert("To install ILS: use the Install icon in your browser address bar, or open the browser menu and choose “Install page as app”.");
      }

    }
  );

  window.addEventListener(
    "appinstalled",
    () => {

      document
        .querySelectorAll("[data-install-app]")
        .forEach(button => {
          button.hidden = true;
        });

    }
  );


  /* =========================================================
     HOMEPAGE DYNAMIC ROTATION
     ---------------------------------------------------------
     Only affects index.html / homepage.
     All other pages remain untouched.
  ========================================================= */

  function setupHomepageRotation() {

    const path =
      location.pathname.replace(/\/+$/, "");

    const isHomepage =
      path === "" ||
      path === "/" ||
      path.endsWith("/index.html");

    if (!isHomepage) return;

    if (!window.ILS) return;


    /*
      Prevent duplicate setup.
    */
    if (window.__ILS_HOME_ROTATION__) return;

    window.__ILS_HOME_ROTATION__ = true;


    /* -------------------------------------------------------
       1. Rotate advocates from a larger live database pool
    ------------------------------------------------------- */

    let advocatePoolPromise = null;

    if (
      typeof window.ILS.advocates === "function" &&
      !window.ILS.advocates.__homeRotationWrapped
    ) {

      const originalAdvocates =
        window.ILS.advocates;

      const wrappedAdvocates =
        async function(options = {}) {

          if (!advocatePoolPromise) {
            advocatePoolPromise = originalAdvocates({
              ...options,
              limit: 12,
              featured: false
            }).catch(error => {
              advocatePoolPromise = null;
              throw error;
            });
          }

          const result = await advocatePoolPromise;

          /*
            ils-core.js currently converts query errors to [].
            Do not pin an empty/error result for the whole page
            session; allow a later homepage refresh to retry.
            A genuinely empty directory may be queried again on
            a later language change, which is preferable to a
            permanently stale empty cache.
          */
          if (!Array.isArray(result) || result.length === 0) {
            advocatePoolPromise = null;
            return [];
          }

          /*
            Time bucket changes every 5 minutes.
            This makes the homepage selection change
            periodically without affecting advocate.html.
          */
          const bucket =
            Math.floor(
              Date.now() / (5 * 60 * 1000)
            );

          if (result.length <= 4) {
            return result;
          }

          const start =
            (bucket * 4) % result.length;

          const rotated =
            result
              .slice(start)
              .concat(result.slice(0, start));

          return rotated.slice(0, 4);
        };

      wrappedAdvocates.__homeRotationWrapped = true;

      window.ILS.advocates =
        wrappedAdvocates;
    }


    /* -------------------------------------------------------
       2. Rotate judgments from a larger live database pool
    ------------------------------------------------------- */

    let judgmentPoolPromise = null;

    if (
      typeof window.ILS.judgments === "function" &&
      !window.ILS.judgments.__homeRotationWrapped
    ) {

      const originalJudgments =
        window.ILS.judgments;

      const wrappedJudgments =
        async function(options = {}) {

          /*
            Fetch the homepage pool once per page session.
            Language changes reuse this in-memory result.
          */
          if (!judgmentPoolPromise) {
            judgmentPoolPromise = originalJudgments({
              ...options,
              limit: 12,
              summaryOnly: true
            }).catch(error => {
              judgmentPoolPromise = null;
              throw error;
            });
          }

          const result = await judgmentPoolPromise;

          /*
            judgments() also converts query errors to [].
            Reset only this homepage cache on an empty result
            so the next homepage refresh can retry.
          */
          if (!Array.isArray(result) || result.length === 0) {
            judgmentPoolPromise = null;
            return [];
          }

          /*
            Keep the pool recent because the original
            judgments() function orders by judgment_date
            descending.

            Every 5 minutes the next 4 records are shown.
          */
          if (result.length <= 4) {
            return result;
          }

          const bucket =
            Math.floor(
              Date.now() / (5 * 60 * 1000)
            );

          const start =
            (bucket * 4) % result.length;

          const rotated =
            result
              .slice(start)
              .concat(result.slice(0, start));

          return rotated.slice(0, 4);
        };

      wrappedJudgments.__homeRotationWrapped = true;

      window.ILS.judgments =
        wrappedJudgments;
    }


    /* -------------------------------------------------------
       3. No periodic homepage reload.
       Repeated reloads caused avoidable database and image
       requests for every visitor with the homepage open.
       Data refreshes on a normal page navigation/reload.
    ------------------------------------------------------- */

  }


  /*
    pwa.js is deferred and is loaded after ils-core.js.
    Wait one microtask so ILS is fully available,
    then install the homepage-only wrapper before
    index.html's inline homepage script runs.
  */
  Promise.resolve().then(
    setupHomepageRotation
  );


  /* =========================================================
     SERVICE WORKER
     EXISTING CODE — UNCHANGED
  ========================================================= */

  if ("serviceWorker" in navigator) {

    window.addEventListener(
      "load",
      async () => {

        try {

          /*
            Remove any old service worker registrations.
          */
          const registrations =
            await navigator.serviceWorker.getRegistrations();

          for (const registration of registrations) {

            const script =
              registration.active?.scriptURL || "";

            if (
              script &&
              !script.includes("sw.js?v=14")
            ) {
              await registration.unregister();
            }

          }

          const registration =
            await navigator.serviceWorker.register(
              "./sw.js?v=14",
              {
                updateViaCache: "none"
              }
            );

          await registration.update();

        } catch (error) {

          console.error(
            "ILS Service Worker Error:",
            error
          );

        }

      }
    );

  }

})();
