(function () {
  "use strict";

  function init() {
    var btn = document.querySelector(".site-menu-btn");
    var nav = document.getElementById("site-primary-nav");
    if (!btn || !nav || window.__siteMobileMenuBound) return;
    window.__siteMobileMenuBound = true;

    document.body.appendChild(nav);

    var mq = window.matchMedia("(max-width: 768px)");
    var scrollY = 0;

    function isMobile() {
      return mq.matches;
    }

    function headerBottom() {
      var header = document.querySelector("header.site-header--bar");
      if (!header) return 56;
      return Math.ceil(header.getBoundingClientRect().bottom);
    }

    function lockScroll() {
      scrollY = window.scrollY || window.pageYOffset || 0;
      document.body.style.position = "fixed";
      document.body.style.top = "-" + scrollY + "px";
      document.body.style.left = "0";
      document.body.style.right = "0";
      document.body.style.width = "100%";
    }

    function unlockScroll() {
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.left = "";
      document.body.style.right = "";
      document.body.style.width = "";
      window.scrollTo(0, scrollY);
    }

    function applyOpen() {
      var top = headerBottom();
      var dark = document.documentElement.classList.contains("theme-dark");
      var scrim = dark ? "rgba(2,6,23,0.52)" : "rgba(15,23,42,0.34)";
      nav.style.cssText =
        "display:flex;flex-direction:column;position:fixed;z-index:10000;" +
        "top:" +
        top +
        "px;left:0;right:0;bottom:0;margin:0;padding:0;border:0;" +
        "background:" +
        scrim +
        ";overflow:hidden;overscroll-behavior:contain;";
      document.documentElement.style.setProperty("--site-mobile-nav-top", top + "px");
    }

    function applyClosed() {
      nav.style.cssText = "display:none;";
      nav.setAttribute("hidden", "");
    }

    function setOpen(open) {
      if (!isMobile()) open = false;

      if (open) {
        nav.removeAttribute("hidden");
        applyOpen();
        lockScroll();
        document.documentElement.setAttribute("data-mobile-menu-open", "");
        nav.classList.add("is-open");
      } else {
        document.documentElement.removeAttribute("data-mobile-menu-open");
        nav.classList.remove("is-open");
        applyClosed();
        unlockScroll();
      }

      btn.setAttribute("aria-expanded", open ? "true" : "false");
      var lang = document.documentElement.getAttribute("lang") || "";
      btn.setAttribute(
        "aria-label",
        lang.toLowerCase().indexOf("en") === 0
          ? open
            ? "Close menu"
            : "Open menu"
          : open
            ? "メニューを閉じる"
            : "メニューを開く"
      );
    }

    applyClosed();

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!isMobile()) return;
      setOpen(!document.documentElement.hasAttribute("data-mobile-menu-open"));
    });

    nav.addEventListener("click", function (e) {
      if (!document.documentElement.hasAttribute("data-mobile-menu-open")) return;
      if (!e.target.closest("ul")) setOpen(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setOpen(false);
    });

    if (mq.addEventListener) {
      mq.addEventListener("change", function () {
        if (!isMobile()) setOpen(false);
      });
    }

    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        if (isMobile()) setOpen(false);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
