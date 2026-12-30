// Jogo ao vivo em vários aparelhos: entra-se com o código e marca-se no mesmo jogo que os relógios (sala.js tem as regras).
// Fala com o Firestore por REST, como os relógios, para todos fazerem exatamente o mesmo. ?emulador=<porta> só para testes em localhost.
import { FIREBASE_CONFIG } from './config.js';
import { paginaMarcador } from './marcador.js?v=28';
import * as S from './sala.js?v=1';

const LS = 'futebol-sala', el = document.getElementById('av'), est = document.getElementById('av-estado');
const teste = location.hostname === 'localhost' && new URLSearchParams(location.search).get('emulador');
const BASE = `${teste ? `http://localhost:${teste}` : 'https://firestore.googleapis.com'}/v1/projects/${teste ? 'demo-x' : FIREBASE_CONFIG.projectId}/databases/(default)/documents/`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ler = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } };
const vazioJogo = () => ({ gameId: '', data: '', brancos: [], pretos: [], minTurno: 6, rondas: 2, fase: 'prep', inicioEpoch: 0, fimEpoch: 0, pausadoEm: 0, pausaTotal: 0,
  eventos: [], penaltis: [], turnos: [], baliza: {}, grFixo: { B: null, P: null }, ladoInicio: null });
function pedir(metodo, url, corpo, cb) {
  fetch(url, { method: metodo, body: corpo || undefined, headers: corpo ? { 'Content-Type': 'application/json' } : {}, cache: 'no-store', signal: AbortSignal.timeout(10000) })
    .then(async (r) => cb(r.status, await r.json().catch(() => ({})))).catch(() => cb(0, null));
}
const ERROS = { codigo: 'Não há nenhum jogo com esse código.', acabou: 'Este jogo ao vivo já fechou.', rede: 'Sem rede. Tenta outra vez.' };

function entrada(erro = '') {
  document.body.classList.remove('modo-jogo'); est.textContent = '';
  const cod = (location.hash.match(/^#([1-8]{6})$/) || [])[1] || '';
  el.innerHTML = `<h2>📡 Jogo ao vivo</h2><p class="mute">Várias pessoas marcam o mesmo jogo, no relógio ou no telemóvel.</p>
    <label for="av-codigo">Código do jogo</label><input id="av-codigo" inputmode="numeric" maxlength="6" autocomplete="off" value="${cod}">
    <label for="av-nome">O teu nome</label><input id="av-nome" maxlength="20" value="${esc(localStorage.getItem('futebol-sala-nome') || '')}">
    ${erro ? `<p class="mute" role="alert" style="color:var(--amarelo)">${erro}</p>` : ''}
    <button class="prim" id="av-entrar" style="width:100%;padding:16px;margin-top:14px;font-size:18px">Entrar</button>`;
  const entrar = el.querySelector('#av-entrar');
  entrar.onclick = () => {
    const codigo = el.querySelector('#av-codigo').value.trim(), nome = el.querySelector('#av-nome').value.trim() || 'Telemóvel';
    if (!/^[1-8]{6}$/.test(codigo)) return entrada('O código tem 6 algarismos, de 1 a 8.');
    localStorage.setItem('futebol-sala-nome', nome);
    entrar.disabled = true; entrar.textContent = 'A entrar…';
    const s = { ap: Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => 'abcdefghijklmnopqrstuvwxyz'[x % 26]).join(''), n: 0, itens: {} };
    S.volta(pedir, BASE, FIREBASE_CONFIG.apiKey, codigo, {}, (r) => {
      if (r.erro) return entrada(ERROS[r.erro]);
      S.receber(s.itens, r.itens); S.apresentar(s, nome, Date.now());
      jogar({ codigo, nome, s });
    });
  };
}

function jogar(a) {
  const guardar = () => { try { localStorage.setItem(LS, JSON.stringify(a)); } catch {} };
  const j = S.montar(vazioJogo(), a.s.itens);
  let visto = 0, ocupado = false, repetir = false, parado = false, erro = '';
  const sala = {
    jogo: j, receber: null,
    mudou() { S.apanhar(a.s, j, Date.now()); S.montar(j, a.s.itens); guardar(); sincronizar(); },
    get serio() { return !S.experiencia(a.s.itens); },
    separar(ev) { S.separar(a.s, ev, Date.now()); S.montar(j, a.s.itens); guardar(); sincronizar(); },
    quem: (ev) => S.quemMarcou(a.s.itens, ev),
    sair() { parado = true; clearInterval(timer); localStorage.removeItem(LS); history.replaceState(null, '', location.pathname + location.search); entrada(); },
  };
  function estado() {
    const n = S.ligados(a.s.itens).length, s = Math.round((Date.now() - visto) / 1000);
    const mal = !!erro || !visto || s > 15;
    est.className = mal ? 'mal' : '';
    est.textContent = erro === 'acabou' || erro === 'codigo' ? 'Este jogo ao vivo já fechou.' : mal ? '⚠️ Sem ligação: o que marcares fica guardado e segue depois' : `📡 ${a.codigo} · ${n} ${n === 1 ? 'aparelho' : 'aparelhos'} neste jogo`;
  }
  function sincronizar() {
    if (parado) return;
    if (ocupado) { repetir = true; return; }
    ocupado = true;
    S.volta(pedir, BASE, FIREBASE_CONFIG.apiKey, a.codigo, a.s.itens, (r) => {
      ocupado = false; if (parado) return;
      erro = r.erro || '';
      if (!r.erro) visto = Date.now();
      if (r.itens && S.receber(a.s.itens, r.itens)) { S.montar(j, a.s.itens); guardar(); sala.receber?.(); }
      estado();
      if (repetir) { repetir = false; sincronizar(); }
    });
  }
  guardar();
  const timer = setInterval(() => { estado(); if (document.visibilityState === 'visible' && erro !== 'acabou' && erro !== 'codigo') sincronizar(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
  addEventListener('online', sincronizar);
  paginaMarcador({ el, sala, teste: S.experiencia(a.s.itens), carregarEquipas: async () => null, enviar: async () => {} });
  sincronizar();
}

const guardado = ler(), noLink = (location.hash.match(/^#([1-8]{6})$/) || [])[1];
if (guardado?.s && (!noLink || noLink === guardado.codigo)) jogar(guardado); else entrada();
