(function () {
  "use strict";

  var STORAGE_KEY = "site-theme";

  function isDarkTheme() {
    return document.documentElement.classList.contains("theme-dark");
  }

  function syncThemeClass(dark) {
    var root = document.documentElement;
    var body = document.body;
    if (dark) {
      root.classList.add("theme-dark");
      if (body) body.classList.add("theme-dark");
    } else {
      root.classList.remove("theme-dark");
      if (body) body.classList.remove("theme-dark");
    }
  }

  function applyStoredTheme() {
    var dark = false;
    try {
      var stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "dark") {
        dark = true;
      } else if (stored === "light") {
        dark = false;
      } else if (
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      ) {
        dark = true;
      }
    } catch (e) {}
    syncThemeClass(dark);
  }

  function setTheme(dark) {
    syncThemeClass(dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
    } catch (e) {}
    syncThemeToggle();
  }

  function syncThemeToggle() {
    var btn = document.getElementById("site-theme-toggle");
    if (!btn) return;
    var dark = isDarkTheme();
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    var lang = document.documentElement.getAttribute("lang") || "";
    if (lang.toLowerCase().indexOf("en") === 0) {
      btn.setAttribute(
        "aria-label",
        dark ? "Switch to light mode" : "Switch to dark mode"
      );
    } else {
      btn.setAttribute(
        "aria-label",
        dark ? "ライトモードに切り替え" : "ダークモードに切り替え"
      );
    }
  }

  function onThemeToggleClick(e) {
    var target = e.target;
    if (!target || !target.closest) return;
    if (!target.closest("#site-theme-toggle")) return;
    e.preventDefault();
    setTheme(!isDarkTheme());
  }

  applyStoredTheme();

  if (!window.__siteThemeClickBound) {
    window.__siteThemeClickBound = true;
    document.addEventListener("click", onThemeToggleClick, true);
  }

  window.SiteTheme = {
    isDark: isDarkTheme,
    set: setTheme,
    sync: syncThemeToggle,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncThemeToggle);
  } else {
    syncThemeToggle();
  }
})();
