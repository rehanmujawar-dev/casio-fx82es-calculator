/*
 * Scales the calculator to fit any screen (phones, tablets, laptops, big monitors).
 * The calculator is drawn at 360px wide; this picks a scale factor from the window size.
 *  - Phones / narrow screens: fit the width (page scrolls down to the help box if needed).
 *  - Desktop / wide screens: fit both width and height so the whole calculator is visible.
 */
(function () {
  'use strict';

  var BASE_W = 360;
  var fit = document.getElementById('fit');
  var calc = document.getElementById('calc');
  if (!fit || !calc) return;

  function apply() {
    var vv = window.visualViewport;
    var vw = Math.min(window.innerWidth, document.documentElement.clientWidth || window.innerWidth);
    var vh = vv ? vv.height : window.innerHeight;

    var availW = vw - 20;
    var availH = vh - 40;
    var h = calc.offsetHeight;           // natural (unscaled) height

    var scale = availW / BASE_W;         // fit width
    var wide = vw >= 700;                // laptop / desktop / tablet landscape
    if (wide) scale = Math.min(scale, availH / h);
    scale = Math.max(0.7, Math.min(scale, wide ? 1.6 : 1.35));

    calc.style.transform = 'scale(' + scale + ')';
    fit.style.width = Math.round(BASE_W * scale) + 'px';
    fit.style.height = Math.round(h * scale) + 'px';
  }

  var timer;
  function schedule() {
    cancelAnimationFrame(timer);
    timer = requestAnimationFrame(apply);
  }

  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  apply();
})();
