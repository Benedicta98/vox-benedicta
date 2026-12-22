/*
 * The thin layer between the app and OpenSheetMusicDisplay: draws one MusicXML score and speaks
 * in 0-based bars only. The app side is the "Host" object (see ScoreView.kt).
 */
(function () {
  'use strict';
  var osmd = null, boxes = [], theme = 'night', here = -1, range = null, zoom = 1, busy = false;
  var INK = { night: '#ece5d3', day: '#1b1712' };
  var host = window.Host || { xml: function () { return ''; }, onLoaded: function () {}, onError: function () {}, onTap: function () {}, onVisible: function () {} };
  var paper = document.getElementById('paper');

  function options() {
    var ink = INK[theme];
    return {
      autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false, drawCredits: false,
      drawPartNames: false, drawPartAbbreviations: false, drawMeasureNumbers: true, drawingParameters: 'compacttight',
      autoGenerateMultipleRestMeasuresFromRestMeasures: false, followCursor: false,
      defaultColorMusic: ink, defaultColorNotehead: ink, defaultColorStem: ink, defaultColorRest: ink, defaultColorLabel: ink, defaultColorTitle: ink
    };
  }

  // Every bar's place on the page in CSS pixels, from the top of its system to the bottom.
  function measureBoxes() {
    boxes = [];
    var unit = 10 * osmd.zoom, list = osmd.GraphicSheet.MeasureList;
    var dx = document.getElementById('osmd').offsetLeft, dy = document.getElementById('osmd').offsetTop;
    for (var i = 0; i < list.length; i++) {
      var box = null;
      for (var s = 0; s < list[i].length; s++) {
        var m = list[i][s];
        if (!m || !m.PositionAndShape || !m.ParentStaffLine) continue;
        var p = m.PositionAndShape.AbsolutePosition, w = m.PositionAndShape.Size.width;
        var top = p.y * unit, bottom = (p.y + 4) * unit;
        if (!box) box = { x: p.x * unit + dx, w: w * unit, y: top, b: bottom };
        else { box.y = Math.min(box.y, top); box.b = Math.max(box.b, bottom); }
      }
      if (box) { box.y += dy - 14; box.b += dy + 14; }
      boxes.push(box);
    }
  }

  function clearMarks(cls) {
    var old = paper.querySelectorAll('.mark.' + cls);
    for (var i = 0; i < old.length; i++) old[i].remove();
  }

  function mark(cls, x, y, w, h) {
    var d = document.createElement('div');
    d.className = 'mark ' + cls;
    d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.width = w + 'px'; d.style.height = h + 'px';
    paper.insertBefore(d, paper.firstChild);
    return d;
  }

  function drawRange() {
    clearMarks('range');
    if (!range) return;
    var run = null;
    for (var i = range[0]; i <= range[1] && i < boxes.length; i++) {
      var b = boxes[i];
      if (!b) continue;
      if (run && Math.abs(run.y - b.y) < 2 && b.x >= run.x) { run.w = b.x + b.w - run.x; run.b = Math.max(run.b, b.b); }
      else { if (run) mark('range', run.x, run.y, run.w, run.b - run.y); run = { x: b.x, y: b.y, w: b.w, b: b.b }; }
    }
    if (run) mark('range', run.x, run.y, run.w, run.b - run.y);
  }

  function drawHere() {
    var b = boxes[here], old = paper.querySelector('.mark.here');
    if (!b) { if (old) old.remove(); return; }
    var d = old || mark('here', b.x, b.y, b.w, b.b - b.y);
    d.style.left = b.x + 'px'; d.style.top = b.y + 'px'; d.style.width = b.w + 'px'; d.style.height = (b.b - b.y) + 'px';
  }

  function reveal(bar, smooth, always) {
    var b = boxes[bar];
    if (!b) return;
    var top = window.scrollY, h = window.innerHeight;
    if (!always && b.y >= top - 2 && b.b < top + h * 0.72) return;
    window.scrollTo({ top: Math.max(0, b.y - h * 0.14), behavior: smooth ? 'smooth' : 'auto' });
  }

  function render() {
    osmd.zoom = zoom;
    osmd.render();
    measureBoxes();
    drawRange();
    drawHere();
  }

  function visible() {
    var top = window.scrollY + 4;
    for (var i = 0; i < boxes.length; i++) if (boxes[i] && boxes[i].y >= top) return i;
    return -1;
  }

  var scrollTimer = 0;
  window.addEventListener('scroll', function () {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () {
      // Scrolling moves the musical place only once that place has left the screen.
      var now = boxes[here], top = window.scrollY;
      if (now && now.b > top + 8 && now.y < top + window.innerHeight - 8) return;
      var v = visible();
      if (v >= 0) { here = v; drawHere(); host.onVisible(v); }
    }, 180);
  }, { passive: true });

  paper.addEventListener('click', function (e) {
    var r = paper.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    var best = -1, dist = 1e9;
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b || x < b.x || x > b.x + b.w) continue;
      var d = y < b.y ? b.y - y : (y > b.b ? y - b.b : 0);
      if (d < dist) { dist = d; best = i; }
    }
    if (best >= 0 && dist < 60) host.onTap(best);
  });

  var width = window.innerWidth;
  window.addEventListener('resize', function () {
    if (!osmd || busy || Math.abs(window.innerWidth - width) < 4) return;
    width = window.innerWidth;
    var keep = here >= 0 ? here : Math.max(0, visible());
    render();
    reveal(keep, false, true);
  });

  window.Score = {
    load: function (bar, z, dark, from, to) {
      busy = true;
      theme = dark ? 'night' : 'day';
      document.body.className = theme;
      zoom = z; here = bar; range = from >= 0 ? [from, to] : null;
      document.getElementById('osmd').innerHTML = '';
      try {
        osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay('osmd', options());
        osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = 0;
        osmd.EngravingRules.PageLeftMargin = 2; osmd.EngravingRules.PageRightMargin = 1;
        osmd.load(host.xml().replace(/^[\uFEFF\s]+/, '')).then(function () {
          render();
          busy = false;
          reveal(bar, false, true);
          host.onLoaded(boxes.length);
        }).catch(function (e) { busy = false; host.onError(String(e && e.message || e)); });
      } catch (e) { busy = false; host.onError(String(e && e.message || e)); }
    },
    zoom: function (z) {
      if (!osmd || busy) return;
      var keep = here >= 0 ? here : Math.max(0, visible());
      zoom = z; render(); reveal(keep, false, true);
    },
    go: function (bar, smooth) { here = bar; drawHere(); reveal(bar, smooth, false); },
    range: function (from, to) { range = from >= 0 ? [from, to] : null; drawRange(); },
    boxes: function () { return boxes; }
  };
})();
