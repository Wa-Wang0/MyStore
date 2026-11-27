/**
 * Light/dark switch for the admin header.
 *
 * Until the admin clicks the switch we follow the operating system / browser
 * setting (Django's "auto" theme). Once clicked, the choice is stored and
 * wins over the system setting.
 */
(function () {
  "use strict";

  var KEY = "kubo-admin-theme";
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function stored() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch (error) {
      return null;
    }
  }

  function systemTheme() {
    return mq && mq.matches ? "dark" : "light";
  }

  function apply(theme) {
    root.dataset.theme = theme;
    document.querySelectorAll(".theme-switch__input").forEach(function (input) {
      input.checked = theme === "dark";
      input.setAttribute("aria-checked", theme === "dark" ? "true" : "false");
    });
  }

  // Set the theme before first paint where possible; the checkbox state is
  // synced once the switch exists in the DOM.
  apply(stored() || systemTheme());

  function init() {
    apply(stored() || systemTheme());

    document.querySelectorAll(".theme-switch__input").forEach(function (input) {
      input.addEventListener("change", function () {
        var theme = input.checked ? "dark" : "light";
        try {
          localStorage.setItem(KEY, theme);
        } catch (error) {
          /* private mode: the theme still applies for this page */
        }
        apply(theme);
      });
    });

    if (mq && typeof mq.addEventListener === "function") {
      mq.addEventListener("change", function () {
        if (!stored()) apply(systemTheme()); // keep following the system
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
