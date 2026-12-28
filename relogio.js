// Página que recebe os jogos do relógio Huawei: lê os códigos QR (o 1.º abre esta página pela câmara do telemóvel, os outros leem-se
// aqui ou um a um), mostra o jogo, deixa dizer quem jogou e envia-o. Serve para iPhone e Android. Nada sai do telemóvel antes de «Enviar».
import { DB, novoToken } from './db.js';
import { golosDe, minutoDe } from './relogio-texto.js';
import { receber, faltam, completo, doQR, abrirJogo, endereco, lerEndereco, eGenerico, numeros, corrigir, problemas, jogoMarcado, equipasDiferentes, fitDoSite } from './relogio-juntar.js';

const $ = document.getElementById('rl');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = 'futebol-relogio-partes', LSF = 'futebol-relogio-feitos';
const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado: segue só em memória */ } };
let guardadas = ler(LS, {}), z = null, camara = null;
let S = null;      // jogo aberto: { txt, jogo, fit, nomes, mapa, liga, ligas, players, games, alvo, u, K, estado }

const data = (d) => { try { return new Date(d + 'T12:00').toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }); } catch { return d; } };
const ajuda = `<p class="mute">No relógio: abre a app Futebol, escolhe o jogo e toca em <b>Enviar</b>. Os códigos vão mudando sozinhos.</p>`;

// ---------- leitura dos códigos ----------
function chegou(texto) {
  const s = receber(guardadas, texto);
  if (!s) return false;
  z = s; gravar(LS, guardadas);
  const t = completo(guardadas[s], s);
  if (t) { pararCamara(); abrir(t); return true; }
  if (!faltam(guardadas[s]).length) { delete guardadas[s]; gravar(LS, guardadas); mostrarPartes('Um dos códigos leu-se mal. Lê-os outra vez.'); return true; }
  mostrarPartes();
  return true;
}
function mostrarPartes(erro = '') {
  const g = z && guardadas[z], f = g ? faltam(g) : [];
  if (camara && document.getElementById('rl-partes')) {              // a câmara está aberta: só muda o progresso
    document.getElementById('rl-partes').outerHTML = barra(g); document.getElementById('rl-txt').textContent = frase(g, f); return;
  }
  $.innerHTML = `<h2>⌚ Jogo do relógio</h2>${erro ? `<p class="rl-erro">${esc(erro)}</p>` : ''}
    <div class="opcao"><p id="rl-txt" style="margin-top:0"><b>${frase(g, f)}</b></p>${barra(g)}
      <div id="rl-cam" hidden><video playsinline muted></video></div>
      <button class="prim rl-grande" id="rl-ler">📷 ${g ? 'Ler os que faltam' : 'Ler os códigos do relógio'}</button>
      <p class="mute" id="rl-aviso">Aponta para o relógio e espera: apanha os códigos à medida que mudam.</p></div>${ajuda}`;
  document.getElementById('rl-ler').onclick = ligarCamara;
}
const frase = (g, f) => (!g ? 'Lê os códigos que o relógio mostra' : `Já li ${g.de - f.length} de ${g.de}. ${f.length === 1 ? 'Falta o código' : 'Faltam os códigos'} ${f.join(', ')}.`);
const barra = (g) => `<div class="rl-partes" id="rl-partes">${g ? Array.from({ length: g.de }, (_, i) => `<i class="${g.p[i + 1] != null ? 'ok' : ''}"></i>`).join('') : ''}</div>`;

async function ligarCamara() {
  const aviso = document.getElementById('rl-aviso'), caixa = document.getElementById('rl-cam'), v = caixa.querySelector('video');
  document.getElementById('rl-ler').hidden = true;
  try {
    const [fluxo] = await Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }), carregarJsQR()]);
    camara = { fluxo }; v.srcObject = fluxo; caixa.hidden = false; await v.play(); lerVideo(v);
  } catch (e) {
    console.error(e); document.getElementById('rl-ler').hidden = false; pararCamara();
    aviso.innerHTML = 'Não consegui abrir a câmara. Autoriza-a, ou usa a câmara normal do telemóvel: aponta-a a cada código e toca na ligação que aparece. Esta página junta-os.';
  }
}
function pararCamara() { camara?.fluxo.getTracks().forEach((t) => t.stop()); camara = null; }
const carregarJsQR = () => window.jsQR || new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'jsqr.js'; s.onload = ok; s.onerror = () => mal(new Error('sem rede')); document.head.append(s); });
function lerVideo(v) {
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const passo = () => {
    if (!camara) return;
    if (v.videoWidth) {
      const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight));
      c.width = v.videoWidth * k; c.height = v.videoHeight * k; x.drawImage(v, 0, 0, c.width, c.height);
      const r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      const t = r && doQR(r.data);
      if (t && !(z && guardadas[z]?.p[parseInt(t[0], 36)] === t.slice(7))) { if (chegou(t)) try { navigator.vibrate?.(60); } catch { /* iPhone não vibra */ } }
    }
    setTimeout(passo, 120);
  };
  passo();
}

// ---------- jogo completo ----------
async function abrir(txt, nomesExtra = {}) {
  $.innerHTML = '<p class="centro">A abrir o jogo…</p>';
  S = { txt, nomesExtra, mapa: {}, liga: null, ligas: [], players: [], games: [], jogos: [], alvo: undefined, u: null, K: null, estado: '' };
  if (!abrirJogo(txt)) { S = null; return mostrarPartes('Este código não é de um jogo terminado.'); }
  S.u = await DB.user().catch(() => null);
  if (S.u) S.ligas = await DB.minhasLigas().catch(() => []);
  // Quem ainda não entrou com o Google mas é moderador (PIN) envia logo, como no marcador do telemóvel.
  S.K = (await DB.getModeracao('chave').catch(() => null))?.chave || null;
  await mudarLiga(S.ligas.length && !S.ligas.some((l) => l.id === null) ? S.ligas[0].id : null);
}
async function mudarLiga(id) {
  S.liga = id; S.db = DB.para ? DB.para(id) : DB;
  const [players, games, jogos] = await Promise.all([S.db.listPlayers().catch(() => null), S.db.listGames().catch(() => []), S.db.listJogosPub().catch(() => [])]);
  S.semRede = !players; S.players = (players || []).filter((p) => p.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  S.games = games; S.jogos = jogos;
  S.nomes = { ...Object.fromEntries((players || []).map((p) => [p.id, p.nome])), ...Object.fromEntries(games.flatMap((g) => Object.entries(g.nomes || {}))), ...S.nomesExtra };
  const r = abrirJogo(S.txt, S.nomes); S.jogo = r.jogo; S.fit = r.fit;
  S.alvo = jogoMarcado(S.jogo, games);
  desenhar();
}
const jaLa = () => S.jogos.map((x) => { try { return { id: x.id, ...JSON.parse(x.json || '{}') }; } catch { return {}; } })
  .find((x) => x.id !== idJogo() && !x.id?.startsWith(idJogo() + '_') && ((S.alvo && x.gameId === S.alvo.id) || (x.inicioEpoch && Math.abs(x.inicioEpoch - S.jogo.inicioEpoch) < 20 * 60000)));
const idJogo = () => 'huawei-' + S.jogo.inicioEpoch;
const enviado = () => ler(LSF, {})[idJogo()];

function desenhar() {
  const j = S.jogo, v = corrigir(j, S.mapa, S.alvo), P = problemas(j, S.mapa), feito = enviado(), la = jaLa(), dif = equipasDiferentes(v, S.alvo);
  const desc = [...j.brancos, ...j.pretos].some((p) => p.nome === '?');
  $.innerHTML = `<h2>⌚ Jogo de ${esc(data(j.data))}</h2>
    <div class="opcao"><div class="rl-res"><span>⚪ Brancos</span><b>${golosDe(v, 'B')} – ${golosDe(v, 'P')}</b><span>Pretos ⚫</span></div>
      <div class="equipas"><div class="eq branco">${v.brancos.map((p) => esc(p.nome)).join('<br>')}</div><div class="eq preto">${v.pretos.map((p) => esc(p.nome)).join('<br>')}</div></div>
      <details><summary class="mute">${j.eventos.length} golos · ${minutoDe(j)} de jogo</summary><div class="rl-golos">${golosDe(v)}</div></details></div>
    ${feito ? `<div class="opcao"><b>✅ ${esc(feito)}</b><p class="mute" style="margin-bottom:0">No relógio, abre este jogo e toca em «Já enviei».</p></div>` : ''}
    ${S.ligas.length > 1 ? `<label for="rl-liga">Liga</label><select id="rl-liga">${S.ligas.map((l) => `<option value="${esc(l.id || '')}" ${l.id === S.liga ? 'selected' : ''}>${esc(l.nome || 'Futebolada semanal')}</option>`).join('')}</select>` : ''}
    <label for="rl-alvo">Que jogo do site é este?</label><select id="rl-alvo"><option value="">Não está marcado no site</option>
      ${[...S.games].sort((a, b) => (b.criado || 0) - (a.criado || 0)).slice(0, 12).map((g) => `<option value="${esc(g.id)}" ${S.alvo?.id === g.id ? 'selected' : ''}>${esc(data(g.data))}</option>`).join('')}</select>
    ${dif ? `<p class="mute">⚠️ As equipas não são as que estão marcadas no site. Vale o que está aqui: confirma os nomes. <button class="peq" id="rl-usar">Preencher com as do site</button></p>` : ''}
    <details ${P.length || desc ? 'open' : ''} style="margin:14px 0"><summary><b>Quem jogou</b></summary>${[['⚪ Brancos', j.brancos], ['⚫ Pretos', j.pretos]].map(([t, l]) => `<h4>${t}</h4>${l.map(linha).join('')}`).join('')}</details>
    ${P.map((x) => `<p class="rl-erro">${esc(x)}</p>`).join('')}
    ${S.semRede ? '<p class="rl-erro">Sem ligação ao site. O jogo está guardado neste telemóvel: tenta outra vez quando tiveres rede.</p><button class="rl-grande" id="rl-tentar">Tentar outra vez</button>' : ''}
    ${la ? `<div class="opcao pedido"><b>Já há um registo deste jogo no site</b> (${golosDe(la, 'B')} – ${golosDe(la, 'P')}). ${S.K ? 'Para não contar duas vezes, este não se envia. Se o do site estiver errado, manda este ao Rui.' : 'O teu vai como proposta e o Rui escolhe qual fica.'}</div>` : ''}
    ${S.u || S.K ? `<button class="prim rl-grande" id="rl-enviar" ${P.length || S.semRede || (la && S.K) ? 'disabled' : ''}>${feito ? 'Enviar outra vez' : 'Enviar para o site'}</button>`
      : `<button class="prim rl-grande" id="rl-entrar" ${S.semRede ? 'disabled' : ''}>Entrar com o Google e enviar</button>`}
    <button class="rl-grande" id="rl-mandar">Mandar ao Rui por mensagem</button>
    <p class="mute">${S.K ? 'Entraste como moderador: o jogo fica logo no site.' : S.u ? `Entraste como ${esc(S.u.email || S.u.displayName || '')}. O jogo aparece no site depois de o Rui o abrir.` : 'Sem conta? «Mandar ao Rui» envia-lhe uma ligação com o jogo inteiro e ele põe-no no site.'}</p>
    <p id="rl-estado" role="status">${S.estado}</p>`;
  ligar();
}
function linha(p) {
  const n = numeros(S.jogo, p.id), m = S.mapa[p.id], sel = m === null ? '-' : (m || (eGenerico(p.id) ? { id: '' } : p)).id;
  const lista = S.players.some((x) => x.id === sel) || !sel || sel === '-' ? S.players : [{ id: sel, nome: (m || p).nome }, ...S.players];
  return `<div class="rl-nomes"><div>${esc(p.nome)}<small>${n.g} golos · ${n.a} assist.</small></div><select data-p="${esc(p.id)}" class="${sel ? '' : 'rl-falta'}" aria-label="Quem é ${esc(p.nome)}">
    <option value="">Quem é?</option>${lista.map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}
    <option value="+">Outra pessoa…</option>${n.aparece ? '' : `<option value="-" ${sel === '-' ? 'selected' : ''}>Não jogou</option>`}</select></div>`;
}
function ligar() {
  const q = (id) => document.getElementById(id);
  q('rl-liga')?.addEventListener('change', (e) => { S.mapa = {}; mudarLiga(e.target.value || null); });
  q('rl-alvo').onchange = (e) => { S.alvo = S.games.find((g) => g.id === e.target.value) || null; desenhar(); };
  q('rl-usar')?.addEventListener('click', () => {
    // Só preenche quem ainda não tem nome: nunca muda quem foi escolhido no relógio.
    for (const [l, g] of [[S.jogo.brancos, S.alvo.brancos || []], [S.jogo.pretos, S.alvo.pretos || []]]) {
      const usados = new Set([...S.jogo.brancos, ...S.jogo.pretos].map((p) => (S.mapa[p.id] || p).id)), livres = g.filter((id) => !usados.has(id));
      const vazios = l.filter((p) => eGenerico(p.id) && !S.mapa[p.id]);
      if (vazios.length === 1 && livres.length === 1) S.mapa[vazios[0].id] = { id: livres[0], nome: S.nomes[livres[0]] || '?' };
      else if (vazios.length) S.estado = `Dos ${l === S.jogo.brancos ? 'Brancos' : 'Pretos'} faltam: ${livres.map((id) => esc(S.nomes[id] || '?')).join(', ') || 'nenhum'}. Tens de dizer tu quem é quem, para os golos ficarem certos.`;
    }
    desenhar();
  });
  $.querySelectorAll('[data-p]').forEach((s) => (s.onchange = () => {
    const id = s.dataset.p;
    if (s.value === '+') { const n = (prompt('Nome do jogador') || '').trim().slice(0, 40); if (n) S.mapa[id] = { id: novoToken(10), nome: n }; }
    else if (s.value === '-') S.mapa[id] = null;
    else if (!s.value) delete S.mapa[id];
    else S.mapa[id] = { id: s.value, nome: S.nomes[s.value] || s.selectedOptions[0].textContent };
    desenhar();
  }));
  q('rl-tentar')?.addEventListener('click', () => mudarLiga(S.liga));
  q('rl-entrar')?.addEventListener('click', async () => {
    try { await DB.login(); const mapa = S.mapa; await abrir(S.txt, S.nomesExtra); S.mapa = mapa; desenhar(); } catch (e) { console.error(e); erro('Não consegui entrar com o Google: ' + e.message); }
  });
  q('rl-enviar')?.addEventListener('click', enviar);
  q('rl-mandar').onclick = mandar;
}
const erro = (t) => { S.estado = `<span class="rl-erro">${esc(t)}</span>`; const e = document.getElementById('rl-estado'); if (e) e.innerHTML = S.estado; };

async function enviar() {
  const b = document.getElementById('rl-enviar'); b.disabled = true; b.textContent = 'A enviar…';
  const jogo = corrigir(S.jogo, S.mapa, S.alvo), ts = Date.now(), gameId = jogo.gameId || '';
  try {
    if (S.K) {
      const id = idJogo(), fit = S.fit?.dono ? fitDoSite(S.fit) : null;
      await S.db.saveResultado(id, { chave: S.K, gameId, ts, origem: 'huawei', json: JSON.stringify({ jogo, fit: fit || {} }) });
      await S.db.saveJogoPub(id, { prova: await prova(S.K, id), ts, json: JSON.stringify(jogo) });
      marcar('Está no site');
    } else {
      // Como um relógio com Google: uma proposta que o admin aceita; os dados de saúde vão à parte e só o próprio e o admin os leem.
      const uid = S.u.uid, id = `${idJogo()}_${uid.slice(0, 8)}`, eu = S.ligas.find((l) => l.id === S.liga)?.player;
      await S.db.saveResultado(id, { relogio: uid, dono: uid, gameId, ts, json: JSON.stringify({ jogo }) });
      if (S.fit?.dono && S.fit.dono === eu) await S.db.saveFitResultado(id, { relogio: uid, ts, json: JSON.stringify(fitDoSite(S.fit)) }).catch((e) => console.error('fit', e));
      marcar('Enviado. Aparece quando o Rui abrir o site');
    }
    S.estado = ''; desenhar();
  } catch (e) {
    console.error(e); desenhar();
    erro(/permission|insufficient/i.test(e.message + e.code) ? 'Esta conta ainda não pode pôr jogos nesta liga. Usa «Mandar ao Rui por mensagem».' : 'Não consegui enviar (' + e.message + '). O jogo continua guardado aqui e no relógio.');
  }
}
function marcar(t) { gravar(LSF, { ...ler(LSF, {}), [idJogo()]: t }); }
async function prova(chave, id) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(chave + id));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function mandar() {
  const jogo = corrigir(S.jogo, S.mapa, S.alvo), v = { ...jogo, grFixo: jogo.grFixo || { B: null, P: null } };
  // Sem os dados de saúde: numa mensagem não têm de ir.
  const url = endereco(location.origin + location.pathname, v, null, Object.fromEntries(S.players.map((p) => [p.id, p.nome])));
  const text = `Jogo de ${data(jogo.data)}: Brancos ${golosDe(jogo, 'B')} – ${golosDe(jogo, 'P')} Pretos. Abre para o pôr no site:`;
  if (navigator.share) { try { await navigator.share({ title: 'Jogo do relógio', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text} ${url}`); S.estado = 'Ligação copiada: cola-a numa mensagem para o Rui.'; } catch { S.estado = `<textarea readonly rows="4" style="width:100%">${esc(url)}</textarea>`; }
  desenhar();
}

// ---------- arranque ----------
function arrancar() {
  const h = location.hash.slice(1) || new URLSearchParams(location.search).get('j') || '', tudo = lerEndereco(h);
  if (tudo) { abrir(tudo.txt, tudo.nomes); return; }
  if (h && chegou(h)) { history.replaceState(null, '', location.pathname + location.search); return; }
  // Aberta sem código: continua o jogo lido há menos tempo.
  const u = Object.keys(guardadas).sort((a, b) => guardadas[b].ts - guardadas[a].ts)[0];
  if (u) { z = u; const t = completo(guardadas[u], u); if (t) { abrir(t); return; } }
  mostrarPartes(h ? 'Este código não é de um jogo.' : '');
}
window.addEventListener('hashchange', () => { if (location.hash.length > 1) arrancar(); });
// Cada código lido com a câmara do telemóvel abre um separador novo: este fica a saber do que os outros leram.
window.addEventListener('storage', (e) => { if (e.key === LS && !S) { guardadas = ler(LS, {}); const t = z && guardadas[z] && completo(guardadas[z], z); if (t) { pararCamara(); abrir(t); } else mostrarPartes(); } });
arrancar();
