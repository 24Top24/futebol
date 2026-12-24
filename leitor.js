// 🎥 Leitor dos golos e do jogo completo (Rui, 24/12): abre logo em ecrã inteiro e deitado, em alta resolução e com zoom.
//
// Resolução: o YouTube já não deixa escolher a qualidade (setPlaybackQuality não faz nada); escolhe-a pelo tamanho do leitor.
// Num telemóvel o leitor tinha ~800 px e vinha em 480p. Por isso o leitor é criado com a largura do vídeo (3840 px → 4K) e
// encolhido com CSS (transform) até caber no ecrã. O zoom é esse mesmo transform, por isso aproximar mostra detalhe a sério.
// Em Android isso não chega (medido a 24/12): o automático do YouTube não passa dos 480p, seja qual for o tamanho ou a rede. Só obedece
// à escolha feita na roda dele, que guarda no telemóvel cerca de um ano: daí o passo guiado «Fixar em 4K» (modo afinar).
//
// Deitado: a app instalada está presa ao alto (manifest), logo rodar o telemóvel não chega. Pede-se ecrã inteiro e
// orientação deitada; onde isso não existe (iPhone), roda-se o leitor com CSS.

const ZOOM_MAX = 6, ZOOM_TOQUE = 2.5;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const relogio = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const NOMES_Q = { highres: '8K', hd2880: '5K', hd2160: '4K', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p', tiny: '144p' };

// Resoluções do menu: a largura do leitor que leva o YouTube a escolher cada uma.
const RESOLUCOES = [['4K', 3840, 'hd2160'], ['1440p', 2560, 'hd1440'], ['1080p', 1920, 'hd1080'], ['480p', 800, 'large']];
const ORDEM_Q = ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080', 'hd1440', 'hd2160', 'hd2880', 'highres'];

// ---------- Contas do zoom (sem DOM) ----------
// Vista: z = zoom (1 = vídeo inteiro no ecrã); x, y = canto do vídeo no palco. W×H = palco; bw×bh = leitor em tamanho real.
export function ajustar(v, W, H, bw, bh) {
  const z = limitar(v.z, 1, ZOOM_MAX), e = Math.min(W / bw, H / bh) * z, w = bw * e, h = bh * e;
  // Mais pequeno do que o palco: ao centro. Maior: nunca se vê para lá da borda do vídeo.
  return { z, e, x: w <= W ? (W - w) / 2 : limitar(v.x, W - w, 0), y: h <= H ? (H - h) / 2 : limitar(v.y, H - h, 0) };
}
// Muda o zoom mantendo debaixo do ponto (px, py) a mesma parte do vídeo.
export function aproximar(v, z, px, py, W, H, bw, bh) {
  z = limitar(z, 1, ZOOM_MAX);
  const k = z / v.z;
  return ajustar({ z, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, W, H, bw, bh);
}

let apiYT = null;
function carregarYT() {
  return apiYT ||= new Promise((ok, ko) => {
    if (window.YT?.Player) return ok(window.YT);
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiYT = null; s.remove(); ko(new Error('YouTube indisponível')); };
    document.head.appendChild(s);
  });
}

// Tem de ser chamado diretamente do toque: o ecrã inteiro só é permitido nesse momento.
// ini/fim (segundos): toca só esse trecho, em repetição; sem fim, toca o vídeo todo. saltos: [{ nome, s }] (golos do jogo completo).
export function abrirLeitor({ titulo = 'Vídeo', yt, ar = 0, ini = 0, fim = 0, mudo = false, saltos = [] }) {
  document.querySelector('.leitor')?.fecharLeitor?.();
  const formato = ar > 0 ? ar : 16 / 9, altura = (w) => Math.round(w / formato);
  // Dados móveis: mais leve por defeito e sem esperar pela alta (Rui, 24/12).
  const moveis = navigator.connection?.type === 'cellular';
  let alvo = moveis ? RESOLUCOES[2] : RESOLUCOES[0], bw = alvo[1], bh = altura(bw);
  const tactil = matchMedia('(pointer: coarse)').matches;
  const antes = document.activeElement;
  const el = document.createElement('div');
  el.className = 'leitor';
  el.tabIndex = -1;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', titulo);
  el.innerHTML = `<div class="lt-palco">
    <div class="lt-video" style="width:${bw}px;height:${bh}px"><div class="lt-yt"></div></div>
    <div class="lt-capa"></div>
    <div class="lt-toque"></div>
    <div class="lt-aviso" role="status">A carregar…</div>
    <div class="lt-cima lt-ctl"><b class="lt-tit"></b><button class="lt-b lt-q" aria-haspopup="true" aria-expanded="false" aria-label="Resolução" hidden></button>
      <a class="lt-b" target="_blank" rel="noopener" href="https://youtu.be/${encodeURIComponent(yt)}?t=${Math.floor(ini)}">YouTube</a>
      <button class="lt-b lt-fechar" aria-label="Fechar">✕</button></div>
    <div class="lt-menu" hidden></div>
    <div class="lt-pedido" hidden><p>O YouTube está a prender este telemóvel numa resolução baixa. Escolhe 4K uma vez e fica guardado.</p>
      <div><button class="lt-b lt-fixar">Fixar em 4K</button><button class="lt-b lt-nao">Agora não</button></div></div>
    <div class="lt-guia" hidden><span>Toca em <b>⚙ › Qualidade › 2160p</b>. Se não vires a ⚙, toca no vídeo.</span><button class="lt-b lt-pronto">Já está</button></div>
    <div class="lt-baixo lt-ctl">${saltos.length ? '<div class="lt-saltos"></div>' : ''}
      <div class="lt-linha"><button class="lt-b lt-play" aria-label="Pausa">⏸</button><button class="lt-b lt-atras" aria-label="Recuar 5 segundos">−5 s</button>
        <input class="lt-pos" type="range" min="0" max="1000" value="0" aria-label="Posição no vídeo"><span class="lt-t">0:00</span>
        <button class="lt-b lt-som" aria-label="Som">${mudo ? '🔇' : '🔊'}</button><button class="lt-b lt-zoom" aria-label="Zoom">🔍 1×</button>
        ${!tactil && document.fullscreenEnabled ? '<button class="lt-b lt-fs" aria-label="Ecrã inteiro">⛶</button>' : ''}</div></div>
  </div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const palco = $('.lt-palco'), video = $('.lt-video'), toque = $('.lt-toque'), aviso = $('.lt-aviso'), pos = $('.lt-pos');
  $('.lt-tit').textContent = titulo;
  const avisar = (t, ms = 0) => { clearTimeout(avisar.t); aviso.textContent = t; aviso.hidden = !t; if (t && ms) avisar.t = setTimeout(() => { aviso.hidden = true; }, ms); };

  // ----- Palco: ocupa o ecrã todo e fica sempre deitado no telemóvel -----
  let W = 1, H = 1, rodado = false, v = { z: 1, x: 0, y: 0, e: 1 };
  const pintar = () => { video.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.e})`; $('.lt-zoom').textContent = `🔍 ${v.z < 1.05 ? 1 : v.z.toFixed(1).replace('.', ',')}×`; };
  let afina = false;   // modo afinar: o leitor do YouTube com os controlos dele, em tamanho normal, para escolher a qualidade
  const medir = () => {
    const w = el.clientWidth, h = el.clientHeight, W0 = W, H0 = H;
    rodado = tactil && h > w;
    [W, H] = rodado ? [h, w] : [w, h];
    palco.classList.toggle('rodado', rodado);
    palco.style.width = `${W}px`; palco.style.height = `${H}px`;
    if (afina) { video.style.width = `${W}px`; video.style.height = `${H - 52}px`; video.style.transform = 'translate(0,52px)'; return; }
    // Ao mudar de tamanho mantém-se ao centro o que estava ao centro.
    const e = Math.min(W / bw, H / bh) * v.z, k = e / v.e;
    v = ajustar({ z: v.z, x: W / 2 - (W0 / 2 - v.x) * k, y: H / 2 - (H0 / 2 - v.y) * k }, W, H, bw, bh);
    pintar();
  };
  // Muda o tamanho real do leitor (é o que muda a resolução) sem mexer no que se vê.
  const tamanho = (w) => { bw = w; bh = altura(w); video.style.width = `${bw}px`; video.style.height = `${bh}px`; medir(); };
  const ponto = (ev) => (rodado ? { x: ev.clientY, y: H - ev.clientX } : { x: ev.clientX, y: ev.clientY });
  const zoomEm = (z, x, y) => { v = aproximar(v, z, x, y, W, H, bw, bh); pintar(); };
  const alternarZoom = (x, y) => zoomEm(v.z > 1.05 ? 1 : ZOOM_TOQUE, x, y);

  const cheio = () => {
    const pedir = el.requestFullscreen || el.webkitRequestFullscreen;
    try { Promise.resolve(pedir?.call(el, { navigationUI: 'hide' })).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* fica a rotação por CSS */ }
  };

  // ----- Controlos: aparecem ao tocar e escondem-se sozinhos enquanto o vídeo anda -----
  let p = null, pronto = false, arrasta = false, relCtl = 0, fechado = false;
  const aTocar = () => p?.getPlayerState?.() === 1;
  const verCtl = (sim = true) => {
    clearTimeout(relCtl); el.classList.toggle('sem-ctl', !sim);
    if (sim) relCtl = setTimeout(() => { if (aTocar() && !arrasta && menu.hidden) el.classList.add('sem-ctl'); }, 3500);
  };
  const tocarParar = () => { if (!pronto) return; aTocar() ? p.pauseVideo() : p.playVideo(); verCtl(); };
  const limites = () => { const b = fim > ini ? fim : p?.getDuration?.() || 0; return [fim > ini ? ini : 0, b]; };
  const irPara = (s) => { if (!pronto) return; const [a, b] = limites(), alvoS = limitar(s, a, Math.max(a, b - 0.5)); if (capa) capaIni = alvoS; p.seekTo(alvoS, true); };

  // ----- Resolução: capa, menu e modo afinar -----
  // O YouTube arranca sempre em baixa e guarda muitos segundos assim. Por isso o golo prepara-se tapado e sem som, e só se mostra quando
  // estiver na resolução pedida: ao chegar lá recomeça-se do início (já mediu a rede e vem logo em alta). Há um limite de espera.
  const GUARDA = 'leitor-4k';   // 'sim' = já fixou neste telemóvel; 'nao' = não quer que se pergunte
  const lembrar = (k) => { try { if (k) localStorage.setItem(GUARDA, k); return localStorage.getItem(GUARDA); } catch { return null; } };
  let capa = false, capaDesde = 0, capaRepetiu = false, capaIni = ini;
  const tapar = (desde) => {
    capa = !moveis; capaDesde = Date.now(); capaRepetiu = false; capaIni = desde;
    el.classList.toggle('tapado', capa);
    if (capa) { p?.mute?.(); avisar('A preparar em alta resolução… (toca para ver já)'); }
  };
  const destapar = () => {
    if (!capa) return;
    capa = false; el.classList.remove('tapado');
    avisar(tactil ? 'Afasta dois dedos ou toca duas vezes para aproximar' : 'Roda do rato ou duplo clique para aproximar; arrasta para mover', 3000);
    if (!mudo) {
      // O Chrome pode parar o vídeo ao ligar o som sem um toque novo: nesse caso segue mudo e o som entra no próximo toque.
      const eu = p; p.unMute?.(); p.setVolume?.(100);
      setTimeout(() => {
        if (fechado || eu !== p || [1, 3].includes(p.getPlayerState?.())) return;
        p.mute(); p.playVideo(); avisar('Toca para ouvir');
        document.addEventListener('pointerup', () => { if (!fechado && eu === p && !mudo) { p.unMute(); p.setVolume(100); avisar(''); } }, { once: true });
      }, 400);
    }
    verCtl();
  };
  const preparar = () => {   // corre a cada 200 ms (vigia)
    if (!capa) return;
    const passou = Date.now() - capaDesde, limite = tactil && lembrar() !== 'sim' ? 8000 : 14000;
    if (aTocar() && ORDEM_Q.includes(p.getPlaybackQuality?.())) {
      // Com a escolha guardada, o YouTube diz logo «4K» mas a imagem ainda vem em 480p: por isso recomeça-se sempre uma vez.
      if (falta()) { /* espera mais um pouco */ }
      else if (!capaRepetiu) { capaRepetiu = true; p.loadVideoById({ videoId: yt, startSeconds: capaIni }); return; }
      else { destapar(); return; }
    } else if (aTocar() && passou > 3000) { destapar(); return; }   // não diz a resolução (iPhone): mostra-se
    if (passou > limite) {
      const presa = aTocar() && falta();
      destapar();
      if (presa && tactil && lembrar() !== 'nao') { avisar(''); $('.lt-pedido').hidden = false; }
    }
  };
  const falta = () => {
    const q = ORDEM_Q.indexOf(p?.getPlaybackQuality?.()), tem = (p?.getAvailableQualityLevels?.() || []).map((k) => ORDEM_Q.indexOf(k));
    return q >= 0 && q < Math.min(ORDEM_Q.indexOf(alvo[2]), tem.length ? Math.max(...tem) : 99);   // os vídeos antigos podem não ter 4K
  };
  const menu = $('.lt-menu');
  const verMenu = (sim) => { menu.hidden = !sim; $('.lt-q').setAttribute('aria-expanded', String(sim)); };
  const escolher = (x) => {
    verMenu(false); verCtl();
    if (x === alvo && !falta()) return;
    alvo = x; tamanho(x[1]);
    if (pronto) { const t = p.getCurrentTime(); tapar(t); p.loadVideoById({ videoId: yt, startSeconds: t }); }
  };
  const afinar = (sim) => {
    const t = p?.getCurrentTime?.() || ini;
    afina = sim; el.classList.toggle('afina', sim); $('.lt-guia').hidden = !sim; $('.lt-pedido').hidden = true; verMenu(false);
    if (!sim) tamanho(alvo[1]); else medir();
    criar(!sim && fim > ini ? ini : t);   // um golo volta ao início, para se ver já em alta
  };
  $('.lt-fixar').onclick = () => afinar(true);
  $('.lt-nao').onclick = () => { lembrar('nao'); $('.lt-pedido').hidden = true; };
  $('.lt-pronto').onclick = () => afinar(false);
  $('.lt-q').onclick = () => {
    if (!menu.hidden) { verMenu(false); return; }
    // No telemóvel só conta a escolha feita na roda do YouTube.
    if (tactil) { afinar(true); return; }
    const tem = p?.getAvailableQualityLevels?.() || [];
    menu.replaceChildren(...RESOLUCOES.filter((x) => !tem.length || tem.includes(x[2])).map((x) => {
      const b = document.createElement('button'); b.className = 'lt-b'; b.textContent = `${x === alvo ? '✓ ' : ''}${x[0]}${x === RESOLUCOES[0] ? ' (melhor)' : ''}`;
      b.onclick = () => escolher(x); return b;
    }));
    verMenu(true); verCtl();
  };

  // ----- Dedos e rato: arrastar, dois dedos, dois toques e roda -----
  const dedos = new Map();
  let mexeu = false, ultimo = null, relToque = 0;
  toque.onpointerdown = (ev) => {
    try { toque.setPointerCapture(ev.pointerId); } catch { /* sem captura também funciona */ }
    if (!dedos.size) mexeu = false;
    verMenu(false);
    if (capa) { destapar(); mexeu = true; }
    const q = ponto(ev); dedos.set(ev.pointerId, { ...q, x0: q.x, y0: q.y });
    if (dedos.size > 1) mexeu = true;
  };
  toque.onpointermove = (ev) => {
    const d = dedos.get(ev.pointerId); if (!d) return;
    const q = ponto(ev);
    if (dedos.size === 1) {
      if (!mexeu && Math.hypot(q.x - d.x0, q.y - d.y0) < 8) return;
      mexeu = true;
      v = ajustar({ z: v.z, x: v.x + q.x - d.x, y: v.y + q.y - d.y }, W, H, bw, bh); pintar();
    } else if (dedos.size === 2) {
      const o = [...dedos].find(([k]) => k !== ev.pointerId)[1];
      const antesD = Math.hypot(d.x - o.x, d.y - o.y) || 1, agoraD = Math.hypot(q.x - o.x, q.y - o.y);
      const mx = (d.x + o.x) / 2, my = (d.y + o.y) / 2, nx = (q.x + o.x) / 2, ny = (q.y + o.y) / 2;
      v = aproximar(v, v.z * (agoraD / antesD), mx, my, W, H, bw, bh);
      v = ajustar({ z: v.z, x: v.x + nx - mx, y: v.y + ny - my }, W, H, bw, bh); pintar();
    }
    d.x = q.x; d.y = q.y;
  };
  const largar = (ev) => {
    const d = dedos.get(ev.pointerId); if (!d) return;
    dedos.delete(ev.pointerId);
    if (mexeu || dedos.size || ev.type === 'pointercancel') return;
    const agora = Date.now();
    if (ultimo && agora - ultimo.t < 300 && Math.hypot(d.x - ultimo.x, d.y - ultimo.y) < 40) { clearTimeout(relToque); ultimo = null; alternarZoom(d.x, d.y); return; }
    ultimo = { t: agora, x: d.x, y: d.y };
    relToque = setTimeout(() => verCtl(el.classList.contains('sem-ctl')), 300);
  };
  toque.onpointerup = largar; toque.onpointercancel = largar;
  toque.addEventListener('wheel', (ev) => { ev.preventDefault(); const q = ponto(ev); zoomEm(v.z * Math.exp(-ev.deltaY / 400), q.x, q.y); }, { passive: false });

  // ----- Fechar -----
  const tecla = (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); fechar(); return; }
    if (ev.target.closest?.('.leitor input')) return;
    if (ev.key === ' ' && !ev.target.closest?.('.leitor button, .leitor a')) { ev.preventDefault(); tocarParar(); }
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); if (pronto) irPara(p.getCurrentTime() + (ev.key === 'ArrowLeft' ? -5 : 5)); verCtl(); }
    else if (ev.key === '+' || ev.key === '-') zoomEm(v.z * (ev.key === '+' ? 1.25 : 0.8), W / 2, H / 2);
  };
  // No telemóvel, sair do ecrã inteiro (gesto de recuar) fecha o leitor.
  const mudouCheio = () => { if (tactil && !document.fullscreenElement && !document.webkitFullscreenElement) fechar(); else medir(); };
  const vigia = setInterval(() => {
    if (!pronto) return;
    preparar();
    const t = p.getCurrentTime?.() ?? 0, st = p.getPlayerState?.(), [a, b] = limites();
    if (fim > ini && st !== 2 && (t >= fim - 0.2 || st === 0 || (t > 0 && t < ini - 1))) { p.seekTo(ini, true); p.playVideo(); }
    if (!arrasta && b > a) pos.value = limitar((t - a) / (b - a), 0, 1) * 1000;
    $('.lt-t').textContent = `${relogio(limitar(t, a, b) - a)} / ${relogio(b - a)}`;
    const q = NOMES_Q[p.getPlaybackQuality?.()] || '';
    $('.lt-q').textContent = `${q} ▾`; $('.lt-q').hidden = !q;
    // Modo afinar: assim que a escolha pega, volta sozinho ao leitor normal.
    if (afina && ORDEM_Q.indexOf(p.getPlaybackQuality?.()) >= ORDEM_Q.indexOf('hd1080')) { lembrar('sim'); alvo = RESOLUCOES[0]; afinar(false); }
  }, 200);
  function fechar() {
    if (fechado) return; fechado = true;
    clearInterval(vigia); clearTimeout(relCtl); clearTimeout(relToque); clearTimeout(avisar.t);
    document.removeEventListener('keydown', tecla); removeEventListener('resize', medir); removeEventListener('hashchange', fechar);
    for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(n, mudouCheio);
    if (document.fullscreenElement === el) document.exitFullscreen().catch(() => {});
    try { p?.destroy?.(); } catch { /* já não existe */ }
    el.remove();
    antes?.focus?.({ preventScroll: true });
  }
  el.fecharLeitor = fechar;
  document.addEventListener('keydown', tecla); addEventListener('resize', medir); addEventListener('hashchange', fechar);
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, mudouCheio);

  // ----- Botões -----
  $('.lt-fechar').onclick = fechar;
  $('.lt-play').onclick = tocarParar;
  $('.lt-atras').onclick = () => { if (pronto) irPara(p.getCurrentTime() - 5); verCtl(); };
  $('.lt-zoom').onclick = () => { alternarZoom(W / 2, H / 2); verCtl(); };
  $('.lt-som').onclick = () => { if (!pronto) return; mudo = !mudo; if (!capa) mudo ? p.mute() : (p.unMute(), p.setVolume(100)); $('.lt-som').textContent = mudo ? '🔇' : '🔊'; verCtl(); };
  $('.lt-fs')?.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : cheio()));
  pos.oninput = () => { arrasta = true; const [a, b] = limites(); irPara(a + (pos.value / 1000) * (b - a)); verCtl(); };
  pos.onchange = () => { arrasta = false; verCtl(); };
  for (const s of saltos) {
    const b = document.createElement('button'); b.className = 'lt-b'; b.textContent = s.nome;
    b.onclick = () => { irPara(s.s); if (pronto) p.playVideo(); verCtl(); };
    $('.lt-saltos').appendChild(b);
  }

  medir();
  if (tactil) cheio();
  el.focus({ preventScroll: true });
  verCtl();

  // Cria o leitor do YouTube (outra vez, ao entrar e sair do modo afinar) a partir do segundo t.
  function criar(t) {
    pronto = false;
    try { p?.destroy?.(); } catch { /* já não existe */ }
    p = null;
    video.replaceChildren(Object.assign(document.createElement('div'), { className: 'lt-yt' }));
    if (!afina) tapar(t); else { capa = false; el.classList.remove('tapado'); avisar(''); }
    carregarYT().then((YT) => {
      if (fechado || p) return;
      const eu = p = new YT.Player($('.lt-yt'), { width: '100%', height: '100%', videoId: yt,
        playerVars: { start: Math.floor(t), autoplay: 1, mute: mudo || capa || afina ? 1 : 0, playsinline: 1, controls: afina ? 1 : 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3 },
        events: {
          onReady: () => { if (fechado || eu !== p) return; pronto = true; if (mudo || capa || afina) p.mute(); if (t) p.seekTo(t, true); p.playVideo(); if (!capa) avisar(''); },
          onStateChange: (e) => { if (eu !== p) return; const b = $('.lt-play'), anda = e.data === 1 || e.data === 3; b.textContent = anda ? '⏸' : '▶'; b.setAttribute('aria-label', anda ? 'Pausa' : 'Tocar'); if (e.data === 1 || e.data === 2) verCtl(!el.classList.contains('sem-ctl') || e.data === 2); },
          onError: () => { if (eu !== p) return; capa = false; el.classList.remove('tapado'); avisar('O YouTube não deixou tocar este vídeo aqui. Usa o botão YouTube, em cima.'); },
        } });
    }).catch(() => { if (!fechado) avisar('Sem ligação ao YouTube. Fecha e tenta outra vez.'); });
  }
  criar(ini);
  return { fechar };
}
