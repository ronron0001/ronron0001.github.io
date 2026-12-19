/* Make equations wider than their text column scrollable, including inline math. */
(() => {
  'use strict';
  async function initialize() {
    if (!window.MathJax?.startup?.promise) return;
    await MathJax.startup.promise;
    await document.fonts.ready;
    const article = document.getElementById('main');
    if (!article) return;
    const label = document.documentElement.lang === 'en'
      ? 'Scroll horizontally to read the whole equation (left and right arrow keys).'
      : '数式は横にスクロールできます（左右の矢印キーでも操作できます）。';
    function update() {
      for (const container of article.querySelectorAll('mjx-container')) {
        const math = container.querySelector('mjx-math');
        if (!math || !container.getClientRects().length) continue;
        const column = container.closest('p, li, td, th, section, article') || article;
        const style = getComputedStyle(column);
        const width = column.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        if (container.getAttribute('display') !== 'true') {
          container.classList.toggle('math-scroll', math.getBoundingClientRect().width > width);
        }
        const scrollable = container.scrollWidth > container.clientWidth + 1 && container.clientWidth > 0;
        if (scrollable) { container.tabIndex = 0; container.title = label; }
        else { container.removeAttribute('tabindex'); container.removeAttribute('title'); }
      }
    }
    let frame;
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    let previousWidth = -1;
    new ResizeObserver(entries => {
      const width = entries[0].contentRect.width;
      if (width !== previousWidth) { previousWidth = width; schedule(); }
    }).observe(article);
    article.addEventListener('toggle', schedule, true);
    window.addEventListener('resize', schedule);
    update();
  }
  if (document.readyState === 'complete') initialize();
  else window.addEventListener('load', initialize, { once: true });
})();
