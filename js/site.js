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

    numberFromBottom(cardsAfterHeading("preprints"));
    numberFromBottom(cardsAfterHeading("journal-articles"));
    numberFromBottom(cardsAfterHeading("oral"));
    numberFromBottom(cardsAfterHeading("poster"));
  }

  function initPublicationSort() {
    var select = document.getElementById("publication-sort");
    if (!select) return;

    // Dates live alongside the visible content in semantic <time> elements.
    // Accept the existing written date as a fallback for newly added entries.
    function dateKey(el) {
      var time = el.querySelector("time[datetime]");
      var source = time ? time.getAttribute("datetime") :
        (el.querySelector(".pub-card__venue") || el).textContent;
      var dates = source.match(/\b\d{4}(?:[-./]\d{1,2}){0,2}\b/g);
      if (!dates) return null;
      var parts = dates[time ? 0 : dates.length - 1].split(/[-./]/).map(Number);
      return parts[0] * 10000 + (parts[1] || 1) * 100 + (parts[2] || 1);
    }

    function sortSiblings(nodes, direction) {
      if (nodes.length < 2) return;
      var parent = nodes[0].parentNode;
      var end = nodes[nodes.length - 1].nextSibling;
      nodes.sort(function (a, b) {
        var first = dateKey(a), second = dateKey(b);
        // Undated entries stay at the end in either direction.
        if (first === null || second === null) return first === second ? 0 : first === null ? 1 : -1;
        return direction * (first - second);
      }).forEach(function (node) { parent.insertBefore(node, end); });
    }

    function sortPublications() {
      var direction = select.value === "asc" ? 1 : -1;
      ["papers-heading", "preprints", "journal-articles", "oral", "poster"].forEach(function (id) {
        var heading = document.getElementById(id);
        if (!heading) return;
        var years = [], el = heading.nextElementSibling;
        while (el && !/^H[23]$/.test(el.tagName)) {
          if (el.matches("details.year-block")) {
            years.push(el);
            sortSiblings(Array.from(el.querySelectorAll(":scope > article.pub-card")), direction);
            el.querySelectorAll(":scope > ol, :scope > ul").forEach(function (list) {
              sortSiblings(Array.from(list.children), direction);
            });
          }
          el = el.nextElementSibling;
        }
        sortSiblings(years, direction);
      });
    }

    select.value = "desc";
    sortPublications();
    select.addEventListener("change", sortPublications);
    select.closest(".publication-tools").hidden = false;
  }

  function init() {
    bindThemeToggle();
    injectThemeToggle();
    initPublicationSort();
    // Assign reference numbers once, after the initial chronological sort.
    // Later sorting moves the original nodes, preserving numbers and open state.
    initPubNumbering();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.IntersectionObserver) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08 });
    document.querySelectorAll('[data-reveal]').forEach(function (el) {
      el.classList.add('reveal-ready');
      observer.observe(el);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
