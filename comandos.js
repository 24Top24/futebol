// Plano de recurso (por testar num relógio): marcar golos com os botões de música de qualquer relógio, sem instalar nada nele.
// O telemóvel fica perto do campo a tocar um som quase mudo; «seguinte» = golo dos Brancos, «anterior» = golo dos Pretos.
// No fim diz-se quem marcou e o jogo segue para relogio.html, que o envia. É separado do marcador normal (marcador.js).
import { DB } from './db.js';
import { endereco } from './relogio-juntar.js';

const $ = document.getElementById('cm'), LS = 'futebol-comandos';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOMES = { B: 'Brancos', P: 'Pretos' }, REPETIDO = 2500;       // dois comandos em 2,5 s são o mesmo golo
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const novo = () => ({ fase: 'prep', inicio: 0, fim: 0, golos: [], jogo: null });
let j = (() => { try { return JSON.parse(localStorage.getItem(LS)) || novo(); } catch { return novo(); } })();
let audio = null, ultimo = 0, games = null, nomes = {}, wake = null, aviso = '';
const salvar = () => { try { localStorage.setItem(LS, JSON.stringify(j)); } catch { /* modo privado */ } };
const n = (e) => j.golos.filter((g) => g.e === e).length;
const tempo = () => (j.fim || Date.now()) - j.inicio;

// 10 s de som quase mudo em ciclo: abaixo de 5 s os telemóveis não mostram os botões de seguinte e anterior.
function som() {
  const f = 8000, N = f * 10, b = new DataView(new ArrayBuffer(44 + N)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); b.setUint32(4, 36 + N, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, f, true); b.setUint32(28, f, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); t(36, 'data'); b.setUint32(40, N, true);
  for (let i = 0; i < N; i++) b.setUint8(44 + i, 128 + (i % 40 < 20 ? 1 : 0));
  return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
}
async function tocar() {
  if (!audio) {
    audio = new Audio(som()); audio.loop = true;
    // Pausa pelo relógio, chamada, outro som: volta a tocar, senão os botões deixam de chegar aqui.
    audio.addEventListener('pause', () => { if (j.fase === 'jogo') setTimeout(() => audio.play().catch(() => { aviso = 'O som parou: toca em «Voltar a ligar os botões».'; desenhar(); }), 400); });
  }
  await audio.play(); aviso = '';
  const m = navigator.mediaSession;
  if (!m) { aviso = 'Este browser não recebe os botões de música.'; return; }
  const liga = (a, f) => { try { m.setActionHandler(a, f); } catch { /* ação que este telemóvel não tem */ } };
  liga('nexttrack', () => golo('B', true)); liga('previoustrack', () => golo('P', true));
  liga('play', () => audio.play()); liga('pause', () => { m.playbackState = 'playing'; audio.play(); });
  liga('seekforward', null); liga('seekbackward', null);             // no iPhone tapavam o seguinte/anterior
  m.playbackState = 'playing'; titulo();
}
// O resultado vai no nome da «música»: vê-se no relógio, para confirmar que o golo entrou.
function titulo(t) {
  if (!navigator.mediaSession || !window.MediaMetadata) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: `Brancos ${n('B')} - ${n('P')} Pretos`, artist: t || 'seguinte = Brancos · anterior = Pretos', album: 'Futebolada' });
}
function golo(e, relogio) {
  if (j.fase !== 'jogo') return;
  if (relogio && Date.now() - ultimo < REPETIDO) return;
  ultimo = Date.now(); j.golos.push({ e, t: Math.floor(tempo() / 100) * 100 }); salvar();
  titulo(`Golo dos ${NOMES[e]} aos ${Math.floor(tempo() / 60000) + 1}'`); try { navigator.vibrate?.(120); } catch { /* iPhone */ }
  desenhar();
}
const ecra = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* sem isso, o som chega */ } };

function desenhar() {
  if (j.fase === 'prep') return prep();
  if (j.fase === 'fim') return fim();
  $.innerHTML = `<div class="cm-tempo" id="cm-t">${mmss(tempo())}</div>${aviso || !audio ? `<div class="cm-aviso">${esc(aviso || 'A página foi recarregada.')}<button class="prim cm-g" id="cm-ligar">Voltar a ligar os botões</button></div>` : ''}
    <div class="cm-placar"><button class="cm-b" data-e="B">${n('B')}<small>⏭ Brancos</small></button><button class="cm-p" data-e="P">${n('P')}<small>⏮ Pretos</small></button></div>
    <button class="cm-g" id="cm-anula" ${j.golos.length ? '' : 'disabled'}>Anular o último golo</button><button class="cm-g perigo" id="cm-fim">Terminar o jogo</button>
    <div class="cm-lista">${[...j.golos].reverse().map((g) => `<div>${Math.floor(g.t / 60000) + 1}' ${g.e === 'B' ? '⚪ Brancos' : '⚫ Pretos'}</div>`).join('')}</div>`;
  $.querySelector('#cm-ligar')?.addEventListener('click', () => tocar().then(desenhar, (x) => { aviso = x.message; desenhar(); }));
  $.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => golo(b.dataset.e)));
  $.querySelector('#cm-anula').onclick = () => { j.golos.pop(); salvar(); titulo('Golo anulado'); desenhar(); };
  $.querySelector('#cm-fim').onclick = () => { if (!confirm('Terminar o jogo?')) return; j.fase = 'fim'; j.fim = Date.now(); salvar(); audio?.pause(); wake?.release?.(); desenhar(); };
}
function prep() {
  $.innerHTML = `<h2>Golos pelos botões de música</h2>
    <div class="cm-aviso"><b>Plano de recurso, ainda por testar com um relógio.</b> Experimenta antes do jogo. O marcador normal do site continua a ser o mais seguro.</div>
    <div class="opcao"><p style="margin-top:0">Serve com qualquer relógio que mande na música do telemóvel, sem instalar nada.</p>
      <p>⏭ <b>Seguinte</b> = golo dos Brancos<br>⏮ <b>Anterior</b> = golo dos Pretos</p>
      <ol style="padding-left:20px;margin-bottom:0"><li>Fecha outras apps de música.</li><li>Toca em Começar e deixa esta página aberta.</li><li>Põe o telemóvel perto do campo, ao alcance do Bluetooth do relógio.</li>
      <li>No relógio, abre o ecrã da música. O nome da música é o resultado: vê se muda quando marcas.</li><li>No fim, dizes aqui quem marcou.</li></ol></div>
    <button class="prim cm-g" id="cm-go">Começar o jogo</button>`;
  $.querySelector('#cm-go').onclick = () => {
    j = { ...novo(), fase: 'jogo', inicio: Date.now() }; salvar(); ecra();
    tocar().then(desenhar, (x) => { aviso = 'O som não arrancou: ' + x.message; desenhar(); });
  };
}
async function fim() {
  if (!games) {
    $.innerHTML = '<p class="centro">A buscar as equipas…</p>';
    const [g, p] = await Promise.all([DB.listGames().catch(() => []), DB.listPlayers().catch(() => [])]);
    games = g.filter((x) => (x.brancos || []).length && (x.pretos || []).length).sort((a, b) => (b.criado || 0) - (a.criado || 0)).slice(0, 8); nomes = Object.fromEntries(p.map((x) => [x.id, x.nome]));
    if (j.jogo == null) j.jogo = games.find((x) => x.data === new Date(j.inicio).toLocaleDateString('sv-SE'))?.id || '';
  }
  const g = games.find((x) => x.id === j.jogo), de = (e) => (g ? (e === 'B' ? g.brancos : g.pretos).map((id) => ({ id, nome: g.nomes?.[id] || nomes[id] || '?' }))
    : [1, 2, 3, 4, 5].map((i) => ({ id: e.toLowerCase() + i, nome: `${e === 'B' ? 'Branco' : 'Preto'} ${i}` })));
  const op = (l, v, z) => `<option value="">${z}</option>${l.map((p) => `<option value="${esc(p.id)}" ${p.id === v ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}`;
  const ag = (e) => de(e === 'B' ? 'P' : 'B').map((p) => ({ id: 'ag:' + p.id, nome: 'Autogolo: ' + p.nome }));
  const falta = j.golos.filter((x) => !x.m).length;
  $.innerHTML = `<h2>Final: ⚪ ${n('B')} – ${n('P')} ⚫</h2><p class="mute">${mmss(tempo())} de jogo</p>
    <label for="cm-jogo">Equipas</label><select id="cm-jogo">${games.map((x) => `<option value="${esc(x.id)}" ${x.id === j.jogo ? 'selected' : ''}>Jogo de ${esc(x.data)}</option>`).join('')}<option value="" ${g ? '' : 'selected'}>Outras: digo os nomes a seguir</option></select>
    <h3>Quem marcou?</h3>${j.golos.map((x, i) => `<div class="cm-golo"><span>${x.e === 'B' ? '⚪' : '⚫'} ${Math.floor(x.t / 60000) + 1}'</span><select data-m="${i}" aria-label="Marcador">${op([...de(x.e), ...ag(x.e)], x.m, 'Marcador?')}</select>
      <select data-a="${i}" aria-label="Assistência" ${x.m?.startsWith('ag:') ? 'disabled' : ''}>${op(de(x.e).filter((p) => p.id !== x.m), x.a, 'Sem assist.')}</select></div>`).join('') || '<p class="mute">Sem golos.</p>'}
    ${falta ? `<p class="mute">Falta dizer quem marcou ${falta} ${falta === 1 ? 'golo' : 'golos'}.</p>` : ''}
    <button class="prim cm-g" id="cm-segue" ${falta ? 'disabled' : ''}>Continuar para enviar</button><button class="cm-g" id="cm-novo">Apagar e começar outro</button>`;
  $.querySelector('#cm-jogo').onchange = (e) => { j.jogo = e.target.value; j.golos.forEach((x) => { delete x.m; delete x.a; }); salvar(); fim(); };
  $.querySelectorAll('[data-m]').forEach((s) => (s.onchange = () => { const x = j.golos[s.dataset.m]; x.m = s.value; if (x.a === x.m || x.m.startsWith('ag:')) x.a = ''; salvar(); fim(); }));
  $.querySelectorAll('[data-a]').forEach((s) => (s.onchange = () => { j.golos[s.dataset.a].a = s.value; salvar(); }));
  $.querySelector('#cm-novo').onclick = () => { if (confirm('Apagar este jogo deste telemóvel?')) { j = novo(); games = null; salvar(); desenhar(); } };
  $.querySelector('#cm-segue').onclick = () => {
    const jogo = { gameId: g?.id || '', data: new Date(j.inicio).toLocaleDateString('sv-SE'), brancos: de('B'), pretos: de('P'), minTurno: 6, rondas: 2, fase: 'fim', inicioEpoch: j.inicio, fimEpoch: j.fim, pausadoEm: 0, pausaTotal: 0,
      eventos: j.golos.map((x) => { const a = x.m.startsWith('ag:'); return { t: x.t, tipo: a ? 'autogolo' : 'golo', equipa: x.e, marcador: a ? x.m.slice(3) : x.m, assist: x.a || null, gr: null, parte: null, epoch: j.inicio + x.t }; }),
      penaltis: [], turnos: [], baliza: {}, enviado: false, ladoInicio: g?.ladoInicio?.B ? g.ladoInicio : null, grFixo: { B: null, P: null } };
    location.href = endereco('relogio.html', jogo, null, nomes);
  };
}
setInterval(() => { const t = document.getElementById('cm-t'); if (t && j.fase === 'jogo') t.textContent = mmss(tempo()); }, 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && j.fase === 'jogo') ecra(); });
desenhar();
