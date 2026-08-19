(function () {
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var nav = document.getElementById('nav');
  window.addEventListener('scroll', function () {
    nav.classList.toggle('is-scrolled', window.scrollY > 12);
  }, { passive: true });

  var revealTargets = document.querySelectorAll('.reveal, .mock-window, .dive-visual');
  if (reduceMotion) {
    revealTargets.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry, i) {
        if (entry.isIntersecting) {
          setTimeout(function () { entry.target.classList.add('is-visible'); }, i * 40);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.2 });
    revealTargets.forEach(function (el) { io.observe(el); });
  }

  var faqItems = document.querySelectorAll('.faq-item');
  function setFaqHeight(item) {
    var answer = item.querySelector('.faq-a');
    if (item.classList.contains('is-open')) {
      answer.style.maxHeight = answer.scrollHeight + 'px';
    } else {
      answer.style.maxHeight = '0px';
    }
  }
  faqItems.forEach(function (item) {
    setFaqHeight(item);
    item.querySelector('.faq-q').addEventListener('click', function () {
      var wasOpen = item.classList.contains('is-open');
      faqItems.forEach(function (other) { other.classList.remove('is-open'); setFaqHeight(other); });
      if (!wasOpen) { item.classList.add('is-open'); setFaqHeight(item); }
    });
  });

  var howSteps = document.querySelectorAll('.how-step');
  var stepIndex = 0;
  function activateStep(i) {
    howSteps.forEach(function (s) { s.classList.remove('is-active'); });
    howSteps[i].classList.add('is-active');
  }
  howSteps.forEach(function (s, i) {
    s.addEventListener('mouseenter', function () { activateStep(i); });
  });
  if (!reduceMotion) {
    setInterval(function () {
      stepIndex = (stepIndex + 1) % howSteps.length;
      activateStep(stepIndex);
    }, 2600);
  }

  var canvas = document.getElementById('scoreCanvas');
  var ctx = canvas.getContext('2d');
  var frame = document.getElementById('canvasFrame');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W, H;

  function resize() {
    var rect = frame.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  var ACCENT = '#c2703d';
  var MUTED = '#d9d4cc';
  var INK = '#c9c2b4';

  function Particle(id) {
    this.id = id;
    this.reset(true);
  }
  Particle.prototype.reset = function (initial) {
    this.x = W * 0.16 + (Math.random() - 0.5) * 14;
    this.y = H * 0.5 + (Math.random() - 0.5) * (H * 0.5);
    this.stage = 0;
    this.score = Math.random();
    this.keep = this.score > 0.38;
    this.speed = 0.0032 + Math.random() * 0.0022;
    this.t = initial ? Math.random() : 0;
    this.wobble = Math.random() * Math.PI * 2;
    this.r = 2.1 + Math.random() * 1.6;
  };

  var particles = [];
  for (var i = 0; i < 46; i++) particles.push(new Particle(i));

  var zoneScanX = W * 0.16;
  var zoneScoreX = W * 0.52;
  var zoneSortInX = W * 0.82;
  var zoneOutY = H * 0.22;
  var zoneExY = H * 0.8;

  function layout() {
    zoneScanX = W * 0.14;
    zoneScoreX = W * 0.5;
    zoneSortInX = W * 0.86;
    zoneOutY = H * 0.22;
    zoneExY = H * 0.8;
  }
  layout();
  window.addEventListener('resize', layout);

  function bez(a, b, c, t) {
    var u = 1 - t;
    return u * u * a + 2 * u * t * b + t * t * c;
  }

  function drawZoneLabel(text, x, y, align) {
    ctx.font = '10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(10,10,11,0.28)';
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  }

  function tick() {
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = 'rgba(10,10,11,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(zoneScoreX, H * 0.08);
    ctx.lineTo(zoneScoreX, H * 0.92);
    ctx.stroke();
    ctx.restore();

    drawZoneLabel('scan', zoneScanX, H * 0.1, 'center');
    drawZoneLabel('score', zoneScoreX, H * 0.1, 'center');
    drawZoneLabel('included', zoneSortInX, zoneOutY - 16, 'center');
    drawZoneLabel('excluded', zoneSortInX, zoneExY + 24, 'center');

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.t += p.speed;
      if (p.t > 1) { p.reset(false); continue; }

      var midY = p.keep
        ? bez(H * 0.5, H * 0.5, zoneOutY, p.t) + Math.sin(p.t * 8 + p.wobble) * (1 - p.t) * 5
        : bez(H * 0.5, H * 0.5, zoneExY, p.t) + Math.sin(p.t * 8 + p.wobble) * (1 - p.t) * 5;

      var x = bez(zoneScanX, zoneScoreX, zoneSortInX, p.t);
      var y = p.t < 0.42 ? (H * 0.5 + Math.sin(p.t * 6 + p.wobble) * 10) : midY;

      var alpha = p.t < 0.06 ? p.t / 0.06 : (p.t > 0.92 ? (1 - p.t) / 0.08 : 1);
      var color = p.t > 0.44 ? (p.keep ? ACCENT : MUTED) : INK;

      ctx.globalAlpha = Math.max(0, Math.min(1, alpha)) * 0.92;
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (!reduceMotion) requestAnimationFrame(tick);
  }

  if (reduceMotion) {
    ctx.clearRect(0, 0, W, H);
    drawZoneLabel('scan', zoneScanX, H * 0.1, 'center');
    drawZoneLabel('score', zoneScoreX, H * 0.1, 'center');
  } else {
    tick();
  }
})();
