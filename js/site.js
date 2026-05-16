(function () {
  "use strict";

  function siteAsset(path) {
    var p = window.location.pathname || "";
    if (/\/(blog|code)\//.test(p)) {
      return "../" + path;
    }
    return path;
  }

  function isDarkTheme() {
    if (window.SiteTheme && window.SiteTheme.isDark) {
      return window.SiteTheme.isDark();
    }
    return document.documentElement.classList.contains("theme-dark");
  }

  function setTheme(dark) {
    if (window.SiteTheme && window.SiteTheme.set) {
      window.SiteTheme.set(dark);
      return;
    }
    var root = document.documentElement;
    var body = document.body;
    if (dark) {
      root.classList.add("theme-dark");
      if (body) body.classList.add("theme-dark");
    } else {
      root.classList.remove("theme-dark");
      if (body) body.classList.remove("theme-dark");
    }
    try {
      localStorage.setItem("site-theme", dark ? "dark" : "light");
    } catch (e) {}
  }

  function syncThemeToggle() {
    if (window.SiteTheme && window.SiteTheme.sync) {
      window.SiteTheme.sync();
    }
  }

  function injectThemeToggle() {
    var end = document.querySelector(".site-nav-top__end");
    if (!end || document.getElementById("site-theme-toggle")) return;
    var lang = document.querySelector(".site-lang");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "site-theme-toggle";
    btn.className = "site-theme-btn";
    btn.setAttribute("aria-pressed", "false");
    var sprite = siteAsset("image/social-sprite.svg");
    btn.innerHTML =
      '<svg class="site-theme-btn-ic" width="20" height="20" aria-hidden="true" data-theme-icon="moon"><use href="' +
      sprite +
      '#i-moon"/></svg>' +
      '<svg class="site-theme-btn-ic" width="20" height="20" aria-hidden="true" data-theme-icon="sun"><use href="' +
      sprite +
      '#i-sun"/></svg>';
    if (lang) {
      end.insertBefore(btn, lang);
    } else {
      end.appendChild(btn);
    }
    bindThemeToggle();
  }

  function bindThemeToggle() {
    syncThemeToggle();
  }

  function prependPubIndex(el, n) {
    if (!el || el.querySelector(".pub-index")) return;
    var span = document.createElement("span");
    span.className = "pub-index";
    span.textContent = "[" + n + "] ";
    el.insertBefore(span, el.firstChild);
  }

  function numberFromBottom(items) {
    var list = items.filter(function (el) {
      return el && el.textContent.indexOf("Coming") === -1;
    });
    list.slice().reverse().forEach(function (el, i) {
      var title = el.querySelector(".pub-card__title");
      if (title) {
        prependPubIndex(title, i + 1);
      } else {
        prependPubIndex(el, i + 1);
      }
    });
  }

  function cardsAfterHeading(headingId) {
    var h = document.getElementById(headingId);
    if (!h) return [];
    var cards = [];
    var el = h.nextElementSibling;
    while (el && el.tagName !== "H3" && el.tagName !== "H2") {
      if (el.matches && el.matches("details")) {
        el.querySelectorAll("article.pub-card").forEach(function (c) {
          cards.push(c);
        });
      }
      el = el.nextElementSibling;
    }
    return cards;
  }

  function initPubNumbering() {
    if (!document.getElementById("papers")) return;

    var paperItems = document.querySelectorAll("#papers ol > li");
    numberFromBottom(Array.prototype.slice.call(paperItems));

    numberFromBottom(cardsAfterHeading("oral"));
    numberFromBottom(cardsAfterHeading("poster"));
  }

  function init() {
    bindThemeToggle();
    injectThemeToggle();
    initPubNumbering();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
