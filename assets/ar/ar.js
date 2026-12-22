/* Le Comptoir — plats en 3D, à poser sur la table (réalité augmentée)
   iPhone : AR Quick Look (.usdz) · Android : Scene Viewer / WebXR (.glb)
   Ajouter un plat : un objet ci-dessous + <id>.glb, <id>.usdz, <id>.jpg, qr-<id>.svg */
(function () {
  'use strict';
  var BASE = new URL('./', document.currentScript.src).href, V = '?v=4';
  var DISHES = [
    { id: 'entrecote', match: 'Entrecôte de bœuf Simental', title: 'Entrecôte de bœuf Simental', size: 'Assiette de 30 cm', hot: true, orbit: '25deg 58deg 105%', from: '-110deg 20deg 190%',
      by: 'Shahriar Shahrabi', url: 'https://sketchfab.com/3d-models/florence-steak-fiorentina-bistecca-969285ae788c41cd914387cecf088708' },
    { id: 'salade', match: '« Salade César »', title: 'Salade César à notre façon', size: 'Assiette de 24 cm', light: '.88', orbit: '20deg 62deg 105%', from: '-120deg 25deg 190%',
      by: 'Nantsune Co. Ltd', url: 'https://sketchfab.com/3d-models/lettuce-bowl-salad-by-chef-yoshida-2df67b7644d742d2b0c198bedfd7c3f2' },
    { id: 'tartelette', match: 'Desserts du moment', title: 'Desserts du moment', size: 'Tartelette de 8,5 cm', orbit: '30deg 68deg 115%', from: '-130deg 30deg 200%',
      by: 'Emm', url: 'https://sketchfab.com/3d-models/raspberry-cake-cfcd4baf21944296bb93fc3c02d51dfe' }
  ];
  var CUBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4zM4 7.4l8 4.6 8-4.6M12 12v9.2"/></svg>';
  var calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var touch = matchMedia('(pointer:coarse)').matches;
  var ui, mv, cur, lib, lastFocus, raf, gen = 0, live = null, isLive = false, starting = false;

  /* ---- Boutons sur la carte ---- */
  DISHES.forEach(function (d) {
    [].some.call(document.querySelectorAll('.menu__panel .dish'), function (el) {
      var h = el.querySelector('h3');
      if (!h || h.textContent.trim().indexOf(d.match) !== 0) return false;
      d.el = el; d.price = el.querySelector('.dish__price').textContent.trim();
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ar-btn'; b.innerHTML = CUBE + ' Voir en 3D';
      b.setAttribute('aria-label', 'Voir en 3D : ' + d.title);
      b.addEventListener('click', function () { open(d); });
      el.appendChild(b);
      return true;
    });
  });
  DISHES = DISHES.filter(function (d) { return d.el; });
  if (!DISHES.length) return;

  function thumbs(box) {
    DISHES.forEach(function (d) {
      var b = document.createElement('button');
      b.type = 'button'; b.dataset.id = d.id; b.setAttribute('aria-label', d.title + ' en 3D');
      b.style.backgroundImage = 'url("' + BASE + d.id + '.jpg")';
      b.addEventListener('click', function () { open(d); });
      box.appendChild(b);
    });
  }
  var tabs = document.getElementById('menuTabs');
  if (tabs) {
    var t = document.createElement('div');
    t.className = 'ar-teaser';
    t.innerHTML = '<div class="ar-teaser__txt"><small>Nouveau</small><b>Posez nos plats sur votre table avant de commander</b></div><div class="ar-teaser__pics"></div>';
    thumbs(t.lastChild);
    tabs.parentNode.insertBefore(t, tabs);
  }

  /* ---- Visionneuse ---- */
  function build() {
    ui = document.createElement('div');
    ui.className = 'ar'; ui.setAttribute('role', 'dialog'); ui.setAttribute('aria-modal', 'true'); ui.setAttribute('aria-label', 'Plat en 3D');
    ui.innerHTML =
      '<div class="ar__stage"></div><div class="ar__cam"></div><canvas class="ar__fx"></canvas><div class="ar__scan"></div>' +
      '<div class="ar__load"><span></span><i><b></b></i></div>' +
      '<div class="ar__top"><div><small></small><h3></h3></div><button type="button" class="ar__close" aria-label="Fermer">&times;</button></div>' +
      '<aside class="ar__qr"><img alt="QR code pour ouvrir ce plat sur votre téléphone"><b>Posez-le sur votre table</b>Scannez avec votre téléphone.</aside>' +
      '<div class="ar__bot"><div class="ar__thumbs"></div><div class="ar__cta"><button type="button" class="ar__place">Poser sur ma table</button><button type="button" class="ar__order"></button></div>' +
      '<button type="button" class="ar__pro">Mode précis : marcher autour du plat</button><p class="ar__msg" role="status"></p><p class="ar__legal"></p></div>';
    document.body.appendChild(ui);
    thumbs(q('.ar__thumbs'));
    q('.ar__close').addEventListener('click', close);
    q('.ar__place').addEventListener('click', place);
    q('.ar__order').addEventListener('click', order);
    q('.ar__pro').addEventListener('click', precise);
    document.addEventListener('keydown', function (e) {
      if (!ui.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        var f = [].filter.call(ui.querySelectorAll('button,a[href]'), function (x) { return x.offsetParent; });
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
  }
  function q(s) { return ui.querySelector(s); }
  function say(s) { q('.ar__msg').textContent = s; }
  function load() {
    if (!lib) lib = new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.type = 'module'; s.src = BASE + 'model-viewer.min.js'; s.onload = ok;
      s.onerror = function () { lib = null; s.remove(); ko(); };
      document.head.appendChild(s);
    });
    return lib;
  }

  function open(d) {
    if (!ui) build();
    if (!ui.classList.contains('open')) lastFocus = document.activeElement;
    var g = ++gen;
    cur = d;
    if (!isLive) ui.classList.remove('ready', 'failed'); ui.classList.toggle('desk', !touch); ui.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
    label();
    q('.ar__top h3').textContent = d.title;
    q('.ar__order').textContent = 'Commander · ' + d.price + ' F';
    q('.ar__qr img').src = BASE + 'qr-' + d.id + '.svg';
    q('.ar__load span').textContent = 'Dressage de l’assiette';
    q('.ar__load b').style.width = '0';
    q('.ar__legal').innerHTML = 'Plat de démonstration. Scan 3D adapté de <a target="_blank" rel="noopener" href="' + d.url + '">' + d.by + '</a> (<a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/deed.fr">CC BY 4.0</a>)';
    [].forEach.call(q('.ar__thumbs').children, function (b) { b.setAttribute('aria-current', b.dataset.id === d.id); });
    if (isLive) { live.setDish(BASE + d.id + '.glb' + V).catch(function () { say('Ce plat n’a pas pu se charger. Réessayez.'); }); return prepare(d, g); }
    say('');
    q('.ar__close').focus({ preventScroll: true });
    prepare(d, g);
  }
  function prepare(d, g) {
    load().then(function () { if (g === gen) show(d, g); }, function () { if (g === gen) fail(); });
  }
  function label() { q('.ar__top small').textContent = cur.size + (isLive ? ' · taille estimée' : ' · taille réelle'); }
  function fail() {
    ui.classList.add('failed');
    q('.ar__load span').textContent = 'Chargement impossible. Vérifiez votre connexion et réessayez.';
  }

  function show(d, g) {
    if (mv) mv.remove();
    mv = document.createElement('model-viewer');
    var bar = '#callToAction=' + encodeURIComponent('Ajouter à ma commande') +
      '&checkoutTitle=' + encodeURIComponent(d.title) + '&checkoutSubtitle=' + encodeURIComponent('Le Comptoir · Abidjan') + '&price=' + encodeURIComponent(d.price + ' F');
    var at = { src: BASE + d.id + '.glb' + V, 'ios-src': BASE + d.id + '.usdz' + V + bar, alt: d.title + ', modèle 3D',
      ar: '', 'ar-modes': 'scene-viewer webxr quick-look', 'ar-scale': 'fixed', 'camera-controls': '', 'touch-action': 'none', 'disable-pan': '',
      'interaction-prompt': 'none', 'shadow-intensity': '1.3', 'shadow-softness': '.8', exposure: d.light || '1.15', 'tone-mapping': 'commerce', 'environment-image': 'neutral',
      'camera-orbit': calm ? d.orbit : d.from, 'field-of-view': '30deg', 'min-camera-orbit': 'auto 5deg 45%', 'max-camera-orbit': 'auto 88deg 220%', 'interpolation-decay': '50' };
    for (var k in at) mv.setAttribute(k, at[k]);
    mv.addEventListener('progress', function (e) { if (g === gen) q('.ar__load b').style.width = Math.round(e.detail.totalProgress * 100) + '%'; });
    mv.addEventListener('error', function () { if (g === gen) fail(); });
    mv.addEventListener('quick-look-button-tapped', order);
    mv.addEventListener('ar-status', function (e) { if (e.detail.status === 'failed') say('La caméra n’a pas pu démarrer. Réessayez dans un endroit plus éclairé.'); });
    mv.addEventListener('load', function () {
      if (g !== gen) return;
      ui.classList.add('ready');
      if (touch) liveLib().catch(function () {});
      if (isLive) return;
      say(touch ? 'Faites tourner le plat, puis posez-le devant vous.' : 'Cliquez et glissez pour faire tourner le plat.');
      if (!calm) {
        mv.setAttribute('interpolation-decay', '420');
        mv.setAttribute('camera-orbit', d.orbit);
        setTimeout(function () { if (g === gen) { mv.setAttribute('interpolation-decay', '50'); mv.setAttribute('auto-rotate', ''); mv.setAttribute('auto-rotate-delay', '1200'); mv.setAttribute('rotation-per-second', '14deg'); } }, 3600);
        steam(d.hot, g);
      }
    });
    q('.ar__stage').appendChild(mv);
  }

  /* Pose instantanée (caméra + gyroscope) : le plat apparaît tout de suite */
  var liveMod;
  function liveLib() {
    return liveMod || (liveMod = import(BASE + 'live.min.js' + V).then(function (m) { return live || (live = m.createLive(q('.ar__cam'))); }, function (e) { liveMod = null; throw e; }));
  }
  function place() {
    if (isLive) { live.place(); buzz(); return; }
    if (starting || !ui.classList.contains('ready')) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return precise();
    if (!live) { say('Encore une seconde, la caméra se prépare…'); liveLib().then(function () { say('C’est prêt : touchez « Poser sur ma table ».'); }, precise); return; }
    var d = cur, g = gen;
    starting = true; say('Autorisez la caméra pour voir le plat sur votre table.');
    var started = live.start();
    Promise.all([started, live.setDish(BASE + d.id + '.glb' + V)]).then(function () {
      starting = false;
      if (g !== gen) { live.stop(); return; }
      isLive = true; ui.classList.add('live'); label(); cancelAnimationFrame(raf);
      q('.ar__place').textContent = 'Reposer ici';
      say('Glissez pour déplacer. Deux doigts pour tourner ou agrandir.'); buzz();
    }, function () {
      starting = false; live.stop();
      if (g === gen) say('La caméra est bloquée. Autorisez-la dans les réglages du navigateur, ou essayez le mode précis.');
    });
  }
  function leaveLive() {
    if (!isLive) return;
    live.stop(); isLive = false; ui.classList.remove('live'); label();
    q('.ar__place').textContent = 'Poser sur ma table';
  }
  function buzz() { if (navigator.vibrate) navigator.vibrate(18); }

  /* RA du téléphone (Quick Look / Scene Viewer) : détecte la table, on peut tourner autour */
  function precise() {
    if (!mv || !mv.loaded) { say('Le plat finit de charger, réessayez dans un instant.'); return; }
    leaveLive();
    if (mv.canActivateAR) { say('Visez une table bien éclairée et bougez doucement le téléphone.'); mv.activateAR(); }
    else say(/iphone|ipad|ipod/i.test(navigator.userAgent) ? 'Pour le mode précis, ouvrez cette page dans Safari.' : 'Ce téléphone ne gère pas le mode précis. Utilisez « Poser sur ma table ».');
  }
  function order() {
    var b = cur.el.querySelector('.dish__add');
    if (!b) return;
    b.click();
    var o = q('.ar__order'), d = cur;
    o.textContent = 'Ajouté ✓';
    say('Ajouté à votre commande. Le panier vous attend en bas de la carte.');
    setTimeout(function () { if (cur === d) o.textContent = 'Commander · ' + d.price + ' F'; }, 1800);
  }
  function close() {
    gen++;
    leaveLive();
    ui.classList.remove('open', 'ready');
    document.documentElement.style.overflow = '';
    cancelAnimationFrame(raf);
    if (mv) { mv.remove(); mv = null; }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* ---- Poussière dorée + vapeur des plats chauds ---- */
  function steam(hot, g) {
    var c = q('.ar__fx'), x = c.getContext('2d'), W, H, P = [];
    cancelAnimationFrame(raf);
    function dust() { return { x: Math.random(), y: Math.random(), r: .5 + Math.random() * 1.3, s: .0002 + Math.random() * .0005, p: Math.random() * 6 }; }
    function puff(a) { return { v: 1, x: .5 + (Math.random() - .5) * .4, a: a, s: .0022 + Math.random() * .0022, r: .018 + Math.random() * .022, p: Math.random() * 6 }; }
    for (var i = 0; i < 34; i++) P.push(dust());
    if (hot) for (i = 0; i < 26; i++) P.push(puff(i / 26));
    (function frame() {
      if (g !== gen) return;
      var w = c.clientWidth, h = c.clientHeight;
      if (W !== w || H !== h) { W = c.width = w; H = c.height = h; }
      x.clearRect(0, 0, W, H);
      P.forEach(function (p) {
        if (p.v) {
          p.a += p.s; if (p.a > 1) Object.assign(p, puff(0));
          var m = Math.min(W, H), X = p.x * m + (W - m) / 2 + Math.sin(p.p + p.a * 5) * m * .04, Y = H * .47 - p.a * m * .42, R = m * p.r * (1 + p.a * 2.2);
          var gr = x.createRadialGradient(X, Y, 0, X, Y, R);
          gr.addColorStop(0, 'rgba(235,240,242,' + (.085 * Math.sin(Math.PI * p.a)).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(235,240,242,0)');
          x.fillStyle = gr; x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill();
        } else {
          p.y -= p.s; p.p += .02; if (p.y < 0) p.y = 1;
          x.fillStyle = 'rgba(217,189,120,' + (.25 + .25 * Math.sin(p.p)).toFixed(2) + ')';
          x.beginPath(); x.arc(p.x * W, p.y * H, p.r, 0, 7); x.fill();
        }
      });
      raf = requestAnimationFrame(frame);
    })();
  }

  /* ---- Lien direct / QR : ?plat=entrecote ---- */
  var want = new URLSearchParams(location.search).get('plat');
  DISHES.forEach(function (d) { if (d.id === want) open(d); });
})();
