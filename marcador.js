// Marcador de jogo no telemóvel (para quando o Rui não vai): o mesmo que a app do relógio, sem sensores.
// Guarda tudo no browser a cada toque (sobrevive a refrescar a página) e envia para resultados/ no fim.

const LS = 'futebol-marcador-jogo';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const minuto = (ms) => `${Math.floor(ms / 60000) + 1}'`;
const outra = (e) => (e === 'B' ? 'P' : 'B');
const DUR = [6, 5, 4, 3, 2, 1];
const PARTES = { pd: 'Pé direito', pe: 'Pé esquerdo', cab: 'Cabeça', out: 'Outro', pen: 'Penálti' };
// Aviso de troca de GR (bip, vibração e a janela a abrir sozinha). Rui 31/10: no telemóvel é chato → interruptor no START,
// guardado neste telemóvel, desligado por defeito. Desligado, o tempo de cada turno continua visível e as trocas registam-se à mão.
const LS_AVISO = 'futebol-marcador-aviso-gr';
const avisoGR = () => { try { return localStorage.getItem(LS_AVISO) === '1'; } catch { return false; } };
// "Como foi?" (pé/cabeça) depois de cada golo (Rui, 01/11): muitas vezes não interessa e atrasa o registo → interruptor no START,
// guardado neste telemóvel, ligado por defeito. Desligado, o golo fica gravado logo a seguir à assistência (sem parte).
const LS_PE = 'futebol-marcador-pe';
const registarPe = () => { try { return localStorage.getItem(LS_PE) !== '0'; } catch { return true; } };
// Dia de hoje na hora de Portugal (toISOString é UTC: entre a meia-noite e a 1h dava o dia anterior).
export const hojeLocal = () => new Date().toLocaleDateString('sv-SE');

// ---------- estado (mesmo formato que o relógio envia) ----------
// Lado de início (Rui, 28/10): quem começa do lado dos balneários — a baliza de BAIXO no desenho (os balneários estão
// atrás dela). Não há troca de campo. Formato do futebol-dev: ladoInicio = { B: 'balnearios' | 'oposto' }.
const sortear = () => ({ B: Math.random() < 0.5 ? 'balnearios' : 'oposto' });
const emBaixo = (l) => (l?.B === 'oposto' ? 'P' : 'B');   // a equipa da metade dos balneários
// Campo na vertical: balizas em cima e em baixo, 🚪 BALNEÁRIOS por baixo. Cada equipa na metade onde começa.
export function campoLados(lado, nomes = {}) {
  if (!lado?.B) return '';
  const b = emBaixo(lado), c = b === 'B' ? 'P' : 'B';
  const metade = (e, onde) => `<div class="cl-metade ${onde} ${e === 'B' ? 'branco' : 'preto'}"><b>${e === 'B' ? '⚪ BRANCOS' : '⚫ PRETOS'}</b>${nomes[e] ? `<small>${nomes[e]}</small>` : ''}</div>`;
  return `<div class="campo-lados" role="img" aria-label="${b === 'B' ? 'Brancos' : 'Pretos'} começam do lado dos balneários">
    <div class="cl-campo"><span class="cl-baliza cima"></span>${metade(c, 'cima')}<span class="cl-meio"></span>${metade(b, 'baixo')}<span class="cl-baliza baixo"></span></div>
    <div class="cl-balneario">🚪 BALNEÁRIOS</div></div>`;
}
function novoJogo(eq) {
  return { gameId: eq?.id || '', data: eq?.data || hojeLocal(), brancos: eq?.brancos || [], pretos: eq?.pretos || [],
    ladoInicio: eq?.ladoInicio?.B ? eq.ladoInicio : sortear(),
    // GR fixo (quem só joga à baliza): { B: id|null, P: id|null }. Essa equipa não roda: ele fica na baliza o jogo todo.
    grFixo: eq?.grFixo || null,
    minTurno: 6, rondas: 2, fase: 'prep', inicioEpoch: 0, fimEpoch: 0, pausadoEm: 0, pausaTotal: 0,
    eventos: [], penaltis: [], baliza: {}, turnos: [], enviado: false, origem: 'telemovel' };
}
// ls: chave própria (o jogo de teste não pisa o jogo a sério guardado neste telemóvel).
const ler = (ls = LS) => { try { return JSON.parse(localStorage.getItem(ls)); } catch { return null; } };
const gravar = (j, ls = LS) => { try { localStorage.setItem(ls, JSON.stringify(j)); } catch {} };
const jogs = (j, e) => (e === 'B' ? j.brancos : j.pretos);
const nome = (j, id) => [...j.brancos, ...j.pretos].find((p) => p.id === id)?.nome || '?';
const golos = (j, e) => j.eventos.filter((x) => x.equipa === e).length;
const decorrido = (j, agora = Date.now()) =>
  j.fase === 'prep' ? 0 : (j.fase === 'fim' ? j.fimEpoch : j.pausadoEm || agora) - j.inicioEpoch - j.pausaTotal;
const fixoDe = (j, e) => j.grFixo?.[e] || null;
function proximoGR(j, e) {
  const l = jogs(j, e); const i = l.findIndex((p) => p.id === j.baliza[e]?.atual);
  return l[(i + 1) % l.length].id;
}
function trocarGR(j, e, novo) {
  const b = j.baliza[e];
  if (j.fase !== 'jogo') { j.baliza[e] = { atual: novo, inicio: 0, expirou: false, dur: j.minTurno }; return; }
  const t = decorrido(j);
  if (b && t > b.inicio) j.turnos.push({ equipa: e, jogador: b.atual, de: b.inicio, ate: t });
  j.baliza[e] = { atual: novo, inicio: t, expirou: false, dur: j.minTurno };
}
function pausar(j) {
  if (j.pausadoEm) { j.pausaTotal += Date.now() - j.pausadoEm; j.pausadoEm = 0; } else j.pausadoEm = Date.now();
}
function terminar(j) {
  if (j.pausadoEm) pausar(j);
  const t = decorrido(j);
  for (const e of ['B', 'P']) { const b = j.baliza[e]; if (b) j.turnos.push({ equipa: e, jogador: b.atual, de: b.inicio, ate: t }); }
  j.fase = 'fim'; j.fimEpoch = Date.now();
}

// ---------- alarme (vibração + bip) ----------
let audio;
function bip() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    for (let k = 0; k < 3; k++) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      const t0 = audio.currentTime + k * 0.45;
      g.gain.setValueAtTime(0.5, t0); g.gain.setValueAtTime(0, t0 + 0.3);
      o.start(t0); o.stop(t0 + 0.32);
    }
  } catch {}
  try { navigator.vibrate?.([600, 250, 600, 250, 600]); } catch {}
}

// =====================================================================
// opts: { el, carregarEquipas: async () => equipa|null, enviar: async (id, doc) => void,
//   mudou?: (jogo) => void            — cada mudança (para os moderadores verem ao vivo),
//   outro?: () => { nome, jogo }|null — alguém noutro telemóvel já está a marcar este jogo,
//   ls?: chave no localStorage, teste?: true = jogo de teste (não vai para o site),
//   sala?: { jogo, mudou(j), receber: null, separar(ev), quem(ev), sair() } = jogo ao vivo em vários aparelhos (aovivo.js) }
export function paginaMarcador(opts) {
  const { el } = opts;
  const sala = opts.sala || null;
  let j = sala ? sala.jogo : ler(opts.ls) || novoJogo(null);
  let modal = null;           // { tipo, ... }
  const abertos = new Set();  // trocas de GR já abertas automaticamente
  const ultimoAlarme = {};
  let wake = null;
  const salvar = () => { if (sala) return sala.mudou(j); gravar(j, opts.ls); try { opts.mudou?.(j); } catch (e) { console.error(e); } };

  async function pedirEcraLigado() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }

  async function carregar() {
    const eq = await opts.carregarEquipas();
    if (!eq) { alert('Ainda não há equipas feitas.'); return; }
    const keep = { minTurno: j.minTurno, rondas: j.rondas };
    j = { ...novoJogo(eq), ...keep }; salvar(); render();
  }

  // Chegou alguma coisa de outro aparelho (j já está atualizado). Com uma pergunta aberta não se mexe no ecrã, senão os botões
  // fugiam debaixo do dedo; exceto se a troca de GR que se pedia já foi feita por outro, ou se o jogo acabou.
  if (sala) sala.receber = () => {
    if (!el.isConnected) return;
    if (modal?.tipo === 'gr' && modal.auto && !j.baliza[modal.e]?.expirou) modal = null;
    if (modal?.gid && !j.eventos.some((x) => x.gids?.[0] === modal.gid)) modal = null;   // o golo que se estava a corrigir foi apagado
    if (j.fase !== 'jogo') modal = null;
    if (!modal) render();
  };

  // ---------- render ----------
  function render() {
    document.body.classList.toggle('modo-jogo', j.fase === 'jogo');   // fundo preto, sem topo nem separadores
    if (j.fase === 'prep') return renderPrep();
    if (j.fase === 'fim') return renderFim();
    renderJogo();
  }

  function renderPrep() {
    const gr = (e) => fixoDe(j, e) || j.baliza[e]?.atual || jogs(j, e)[0]?.id;
    const selGR = (e, ps) => fixoDe(j, e)
      ? `<div class="opcao" style="margin:0">🧤 <b>${esc(nome(j, fixoDe(j, e)))}</b> <span class="mute">— só joga à baliza: fica o jogo todo, sem turnos</span></div><input type="hidden" id="m-gr${e}" value="${fixoDe(j, e)}">`
      : `<select id="m-gr${e}">${ps.map((p) => `<option value="${p.id}" ${gr(e) === p.id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>`;
    const ou = opts.outro?.();
    el.innerHTML = `
      <h2>⚽ Marcador do jogo</h2>
      ${opts.teste ? '<div class="teste-faixa">🧪 JOGO DE TESTE — não conta para nada</div>' : ''}
      ${ou ? `<div class="opcao pedido"><b>⏱ ${esc(ou.nome)} já está a marcar este jogo</b> <span class="mute">(⚪ ${golos(ou.jogo, 'B')} – ${golos(ou.jogo, 'P')} ⚫, ${mmss(decorrido(ou.jogo))})</span>
        <p class="mute" style="margin:4px 0 8px">Só um telemóvel marca. Se o dele ficou sem bateria ou sem rede, assume aqui: continua com tudo o que ele já registou.</p>
        <button class="prim" id="m-assumir" style="width:100%">Assumir a marcação</button></div>` : ''}
      <div class="opcao"><div class="linha" style="justify-content:space-between"><b>Equipas ${esc(j.data)}</b>${sala ? '' : '<button class="peq" id="m-eq">Carregar as mais recentes</button>'}</div>
        ${j.brancos.length ? `<div class="equipas"><div class="eq branco"><h4>⚪ Brancos</h4>${j.brancos.map((p) => esc(p.nome)).join('<br>')}</div>
          <div class="eq preto"><h4>⚫ Pretos</h4>${j.pretos.map((p) => esc(p.nome)).join('<br>')}</div></div>` : '<p class="mute">Carrega as equipas feitas no site.</p>'}</div>
      ${j.brancos.length ? `
      <label>Quem começa do lado dos balneários</label>
      ${campoLados(j.ladoInicio)}
      <button class="peq" id="m-lados" style="width:100%;margin-top:6px">⇄ Trocar lados</button>
      <label>Minutos por turno de GR</label><div class="linha">${DUR.map((m) => `<button class="peq ${j.minTurno === m ? 'on' : ''}" data-min="${m}">${m}</button>`).join('')}</div>
      <label>Rondas de baliza</label><div class="linha">${[2, 3].map((r) => `<button class="peq ${j.rondas === r ? 'on' : ''}" data-ron="${r}">${r}</button>`).join('')}
        <span class="mute">${j.rondas * jogs(j, fixoDe(j, 'B') ? 'P' : 'B').length * j.minTurno} min de jogo</span></div>
      <label>${fixoDe(j, 'B') ? 'GR' : '1.º GR'} ⚪</label>${selGR('B', j.brancos)}
      <label>${fixoDe(j, 'P') ? 'GR' : '1.º GR'} ⚫</label>${selGR('P', j.pretos)}
      <label style="margin-top:14px"><input type="checkbox" id="m-aviso" ${avisoGR() ? 'checked' : ''} style="width:auto"> ⏰ Aviso de troca de GR <span class="mute">(bip, vibração e pergunta quem vai; fica guardado neste telemóvel)</span></label>
      <label style="margin-top:8px"><input type="checkbox" id="m-pe" ${registarPe() ? 'checked' : ''} style="width:auto"> 🦶 Registar como foi o golo <span class="mute">(pé direito/esquerdo, cabeça…; fica guardado neste telemóvel)</span></label>
      ${sala?.serio ? '<div class="opcao pedido" id="m-espera" style="margin-top:16px">⏳ O jogo começa no relógio Android. Este ecrã muda sozinho.</div>' : '<button class="prim" id="m-start" style="width:100%;margin-top:16px;padding:16px;font-size:20px">START GAME</button>'}
      <p class="mute">O ecrã fica ligado durante o jogo. ${sala?.serio ? 'O resultado que conta é enviado pelo relógio no fim.' : sala ? 'Começa para todos os que estão ligados.' : 'No fim o jogo é enviado para o site.'}</p>` : ''}`;
    if (!sala) el.querySelector('#m-eq').onclick = carregar;
    el.querySelector('#m-assumir')?.addEventListener('click', () => {
      if (!confirm(`Assumir a marcação no lugar de ${ou.nome}? O telemóvel dele deixa de contar.`)) return;
      j = { ...ou.jogo, enviado: false }; salvar(); bipDesbloquear(); ecraInteiro(); pedirEcraLigado(); render();
    });
    el.querySelector('#m-lados')?.addEventListener('click', () => {
      j.ladoInicio = { B: j.ladoInicio?.B === 'balnearios' ? 'oposto' : 'balnearios' }; salvar(); render();
    });
    el.querySelector('#m-pe')?.addEventListener('change', (e) => { try { localStorage.setItem(LS_PE, e.target.checked ? '1' : '0'); } catch {} });
    el.querySelector('#m-aviso')?.addEventListener('change', (e) => { try { localStorage.setItem(LS_AVISO, e.target.checked ? '1' : '0'); } catch {} });
    el.querySelectorAll('[data-min]').forEach((b) => (b.onclick = () => { j.minTurno = Number(b.dataset.min); salvar(); render(); }));
    el.querySelectorAll('[data-ron]').forEach((b) => (b.onclick = () => { j.rondas = Number(b.dataset.ron); salvar(); render(); }));
    el.querySelector('#m-start')?.addEventListener('click', () => {
      j.baliza = { B: { atual: el.querySelector('#m-grB').value, inicio: 0, expirou: false, dur: j.minTurno, ...(fixoDe(j, 'B') ? { fixo: true } : {}) },
                   P: { atual: el.querySelector('#m-grP').value, inicio: 0, expirou: false, dur: j.minTurno, ...(fixoDe(j, 'P') ? { fixo: true } : {}) } };
      if (ou && !confirm(`${ou.nome} já está a marcar. Começar outro registo mesmo assim? (fica duplicado)`)) return;
      // A data do jogo é o dia em que começa (não o dia em que se fizeram as equipas).
      j.fase = 'jogo'; j.inicioEpoch = Date.now(); j.data = hojeLocal(); salvar(); bipDesbloquear(); ecraInteiro(); pedirEcraLigado(); render();
    });
  }
  // O áudio só toca depois de um toque do utilizador: "acorda-o" no START.
  function bipDesbloquear() { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {} }
  // Ecrã inteiro durante o jogo (Android; no iPhone só com a app instalada no ecrã principal).
  function ecraInteiro() { try { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); } catch {} }
  function sairEcraInteiro() { try { if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {}); } catch {} }

  function renderJogo() {
    const t = decorrido(j);
    el.innerHTML = `${opts.teste ? '<div class="teste-faixa">🧪 TESTE</div>' : ''}
      <div class="mtopo" id="m-tempo">${j.pausadoEm ? '⏸ PAUSA — toca para retomar' : mmss(t)}</div>
      <div class="mplacar">${['B', 'P'].map((e) => `<button class="mgolo ${e === 'B' ? 'branco' : 'preto'}" data-golo="${e}">${golos(j, e)}${j.ladoInicio?.B && emBaixo(j.ladoInicio) === e ? '<small class="mlado">🚪 lado dos balneários</small>' : ''}</button>`).join('')}</div>
      <div class="mplacar">${['B', 'P'].map((e) => {
        const b = j.baliza[e]; const resta = b.dur * 60000 - (t - b.inicio);
        if (b.fixo) return `<div class="mgr">🧤 ${esc(nome(j, b.atual))}<b>GR fixo</b></div>`;
        return `<button class="mgr ${b.expirou || resta < 30000 ? 'alerta' : ''}" data-gr="${e}">🧤 ${esc(nome(j, b.atual))}<b>${b.expirou ? 'TROCA!' : mmss(resta)}</b></button>`;
      }).join('')}</div>
      <div class="linha" style="margin:10px 0">
        <button class="peq" id="m-pausa">${j.pausadoEm ? '▶ Retomar' : '⏸ Pausa'}</button>
        ${document.fullscreenEnabled && !document.fullscreenElement ? '<button class="peq" id="m-ecra" title="Ecrã inteiro">⛶</button>' : ''}
        <button class="peq" id="m-dur">⏱ Turnos GR: ${j.minTurno} min</button>
        ${j.eventos.length ? '<button class="peq" id="m-undo">↩ Anular último golo</button>' : ''}
        ${sala?.serio ? '' : '<button class="peq perigo" id="m-stop">⏹ Terminar</button>'}</div>
      <div class="mlista">${lista()}</div>
      ${modal ? renderModal() : ''}`;
    el.querySelector('#m-ecra')?.addEventListener('click', () => { ecraInteiro(); setTimeout(render, 300); });
    const pausa = () => { if (sala && !j.pausadoEm && !confirm('Pausar o jogo para todos?')) return; pausar(j); salvar(); render(); };
    el.querySelector('#m-tempo').onclick = pausa; el.querySelector('#m-pausa').onclick = pausa;
    el.querySelector('#m-dur').onclick = () => { j.minTurno = DUR[(DUR.indexOf(j.minTurno) + 1) % DUR.length]; salvar(); render(); };
    el.querySelector('#m-undo')?.addEventListener('click', () => { if (confirm('Anular o último golo?')) { const ev = j.eventos.pop(); if (ev?.parte === 'pen') j.penaltis = (j.penaltis || []).filter((pn) => pn.t !== ev.t); salvar(); render(); } });
    el.querySelector('#m-stop')?.addEventListener('click', () => { if (confirm(sala ? 'Terminar o jogo para todos os aparelhos?' : 'Terminar o jogo?')) { terminar(j); salvar(); sairEcraInteiro(); render(); if (!sala) enviar(); } });
    el.querySelectorAll('[data-golo]').forEach((b) => (b.onclick = () => { modal = { tipo: 'marcador', e: b.dataset.golo }; render(); }));
    el.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => { modal = { tipo: 'editar', gid: b.dataset.ed }; render(); }));
    el.querySelectorAll('[data-gr]').forEach((b) => (b.onclick = () => { modal = { tipo: 'gr', e: b.dataset.gr }; render(); }));
    ligarModal();
  }

  // Golos e penáltis falhados/defendidos, o mais recente primeiro.
  const lista = () => [...j.eventos.map((ev) => ({ t: ev.t, h: sala ? `<button class="peq" data-ed="${ev.gids?.[0]}" style="width:100%;text-align:left;margin-bottom:4px${ev.duvida ? ';outline:2px solid var(--amarelo)' : ''}">${minuto(ev.t)} ${descr(ev)}${ev.duvida ? ' <b>· quem marcou?</b>' : ''} <span class="mute">${esc(sala.quem(ev))}</span></button>` : descr(ev), ed: !!sala })),
    ...(j.penaltis || []).filter((pn) => pn.resultado !== 'golo').map((pn) => ({ t: pn.t,
      h: `<span class="mute">${pn.equipa === 'B' ? '⚪' : '⚫'} penálti de ${esc(nome(j, pn.marcador))} ${pn.resultado === 'defendido' ? `defendido por ${esc(nome(j, pn.gr))}` : 'falhado'}</span>` }))]
    .sort((a, b) => b.t - a.t).map((x) => (x.ed ? x.h : `<div>${minuto(x.t)} ${x.h}</div>`)).join('');
  const descr = (ev) => `${ev.equipa === 'B' ? '⚪' : '⚫'} ${ev.tipo === 'autogolo' ? `AG ${esc(nome(j, ev.marcador))}`
    : esc(nome(j, ev.marcador)) + (ev.assist ? ` (${esc(nome(j, ev.assist))})` : '')}${ev.parte ? ` · ${PARTES[ev.parte]}` : ''}`;

  function renderModal() {
    const m = modal, cor = m.e === 'B' ? '⚪' : '⚫';
    const lista = (ps, attr) => ps.map((p) => `<button class="mopc" ${attr}="${p.id}">${esc(p.nome)}</button>`).join('');
    let corpo = '';
    if (m.tipo === 'marcador') corpo = `<h3>Golo ${cor} — quem marcou?</h3>${lista(jogs(j, m.e), 'data-marc')}<button class="mopc auto" id="m-ag">Autogolo</button><button class="mopc sem" id="m-pen">⚽ Penálti</button>`;
    if (m.tipo === 'assist') corpo = `<h3>Assistência?</h3><button class="mopc sem" data-as="">Sem assistência</button>${lista(jogs(j, m.e).filter((p) => p.id !== m.marcador), 'data-as')}`;
    if (m.tipo === 'parte') corpo = `<h3>Como foi?</h3><div class="mpartes">${Object.entries(PARTES).map(([k, n]) => `<button class="mopc" data-parte="${k}">${n}</button>`).join('')}</div>`;
    if (m.tipo === 'pen') corpo = `<h3>Penálti ${cor} — quem bate?</h3>${lista(jogs(j, m.e), 'data-penm')}`;
    if (m.tipo === 'penres') corpo = `<h3>Penálti de ${esc(nome(j, m.marcador))}</h3>
      <button class="mopc" data-penr="golo">⚽ GOLO</button>
      <button class="mopc sug" data-penr="defendido">🧤 Defendido por ${esc(nome(j, j.baliza[outra(m.e)]?.atual))}</button>
      <button class="mopc sem" data-penr="fora">Fora / poste</button>`;
    if (m.tipo === 'auto') corpo = `<h3>Autogolo de quem?</h3>${lista(jogs(j, outra(m.e)), 'data-autog')}`;
    const ev = m.gid && j.eventos.find((x) => x.gids?.[0] === m.gid);
    if (m.tipo === 'editar') corpo = !ev ? '' : `<h3>${minuto(ev.t)} ${descr(ev)}</h3>
      ${ev.duvida ? `<p class="mute">Marcaram este golo com nomes diferentes.</p><button class="mopc sug" id="m-certo">✔ Foi ${esc(nome(j, ev.marcador))}</button>` : ''}
      <button class="mopc" data-muda="marcador">Mudar quem marcou</button>${ev.tipo === 'golo' && ev.parte !== 'pen' ? '<button class="mopc" data-muda="assist">Mudar a assistência</button>' : ''}
      ${ev.gids.length > 1 ? `<button class="mopc sem" id="m-outro">São ${ev.gids.length} golos diferentes</button>` : ''}<button class="mopc auto" id="m-apagar">Anular este golo</button>`;
    if (m.tipo === 'mudar') corpo = `<h3>${m.campo === 'assist' ? 'Assistência?' : 'Quem marcou?'}</h3>${m.campo === 'assist' ? '<button class="mopc sem" data-novo="">Sem assistência</button>' : ''}
      ${lista(jogs(j, ev.tipo === 'autogolo' ? outra(ev.equipa) : ev.equipa).filter((p) => m.campo !== 'assist' || p.id !== ev.marcador), 'data-novo')}`;
    if (m.tipo === 'gr') {
      const b = j.baliza[m.e], sug = proximoGR(j, m.e);
      const ordem = [...jogs(j, m.e)].sort((a, c) => (a.id === sug ? -1 : c.id === sug ? 1 : 0));
      corpo = `<h3>${b.expirou ? `⏰ Troca ${cor}: novo GR?` : `Baliza ${cor} — quem vai?`}</h3>
        ${b.expirou ? '<button class="mopc sem" id="m-golo1">⚽ Marcar golo primeiro</button>' : ''}
        <button class="mopc" id="m-durgr">⏱ Este turno: ${j.minTurno} min (toca para mudar)</button>
        ${ordem.map((p) => `<button class="mopc ${p.id === sug ? 'sug' : ''}" data-novogr="${p.id}">${esc(p.nome)}${p.id === b.atual ? ' · está na baliza' : p.id === sug ? ' · próximo' : ''}</button>`).join('')}`;
    }
    return `<div class="mfundo"><div class="mcaixa">${corpo}<button class="mopc fechar" id="m-fechar">Cancelar</button></div></div>`;
  }

  function ligarModal() {
    if (!modal) return;
    const q = (s) => el.querySelectorAll(s);
    el.querySelector('#m-fechar').onclick = () => { modal = null; render(); };
    const ev = modal.gid && j.eventos.find((x) => x.gids?.[0] === modal.gid);
    const acaba = () => { modal = null; salvar(); render(); };
    el.querySelector('#m-certo')?.addEventListener('click', () => { ev.certo = true; acaba(); });
    el.querySelector('#m-outro')?.addEventListener('click', () => { sala.separar(ev); modal = null; render(); });
    el.querySelector('#m-apagar')?.addEventListener('click', () => {
      j.eventos.splice(j.eventos.indexOf(ev), 1);
      if (ev.parte === 'pen') j.penaltis = j.penaltis.filter((pn) => !(pn.resultado === 'golo' && pn.t === ev.t && pn.equipa === ev.equipa));
      acaba();
    });
    q('[data-muda]').forEach((b) => (b.onclick = () => { modal = { tipo: 'mudar', campo: b.dataset.muda, gid: modal.gid }; render(); }));
    q('[data-novo]').forEach((b) => (b.onclick = () => {
      if (modal.campo === 'marcador' && ev.assist === b.dataset.novo) ev.assist = null;
      if (modal.campo === 'marcador' && ev.duvida) ev.certo = true;
      ev[modal.campo] = b.dataset.novo || null; acaba();
    }));
    q('[data-marc]').forEach((b) => (b.onclick = () => { modal = { tipo: 'assist', e: modal.e, marcador: b.dataset.marc }; render(); }));
    el.querySelector('#m-ag')?.addEventListener('click', () => { modal = { tipo: 'auto', e: modal.e }; render(); });
    el.querySelector('#m-pen')?.addEventListener('click', () => { modal = { tipo: 'pen', e: modal.e }; render(); });
    q('[data-penm]').forEach((b) => (b.onclick = () => { modal = { tipo: 'penres', e: modal.e, marcador: b.dataset.penm }; render(); }));
    q('[data-penr]').forEach((b) => (b.onclick = () => {
      const t = decorrido(j), gr = j.baliza[outra(modal.e)]?.atual || null, r = b.dataset.penr;
      (j.penaltis ||= []).push({ t, equipa: modal.e, marcador: modal.marcador, gr, resultado: r });
      if (r === 'golo') j.eventos.push({ t, tipo: 'golo', equipa: modal.e, marcador: modal.marcador, assist: null, gr, parte: 'pen' });
      try { navigator.vibrate?.(120); } catch {}
      modal = null; salvar(); render();
    }));
    const gravarGolo = (assist, parte) => {
      const t = decorrido(j);
      j.eventos.push({ t, tipo: 'golo', equipa: modal.e, marcador: modal.marcador, assist, gr: j.baliza[outra(modal.e)]?.atual || null, parte });
      try { navigator.vibrate?.(120); } catch {}
      modal = null; salvar(); render();
    };
    q('[data-as]').forEach((b) => (b.onclick = () => {
      if (!registarPe()) return gravarGolo(b.dataset.as || null, null);   // sem "Como foi?"
      modal = { ...modal, tipo: 'parte', assist: b.dataset.as || null }; render();
    }));
    q('[data-parte]').forEach((b) => (b.onclick = () => gravarGolo(modal.assist, b.dataset.parte)));
    q('[data-autog]').forEach((b) => (b.onclick = () => {
      j.eventos.push({ t: decorrido(j), tipo: 'autogolo', equipa: modal.e, marcador: b.dataset.autog, assist: null, gr: j.baliza[outra(modal.e)]?.atual || null, parte: null });
      modal = null; salvar(); render();
    }));
    el.querySelector('#m-golo1')?.addEventListener('click', () => { modal = null; render(); });
    el.querySelector('#m-durgr')?.addEventListener('click', () => { j.minTurno = DUR[(DUR.indexOf(j.minTurno) + 1) % DUR.length]; salvar(); render(); });
    q('[data-novogr]').forEach((b) => (b.onclick = () => { trocarGR(j, modal.e, b.dataset.novogr); modal = null; salvar(); render(); }));
  }

  // ---------- fim / envio ----------
  async function enviar() {
    try {
      await opts.enviar('tel-' + j.inicioEpoch, j);
      j.enviado = true; salvar();
    } catch (e) { console.error(e); }
    render();
  }

  function renderFim() {
    el.innerHTML = `<div class="fim"><h2>Final: ⚪ ${golos(j, 'B')} – ${golos(j, 'P')} ⚫</h2>
      <p>${mmss(decorrido(j))} de jogo</p>
      <p>${opts.teste ? '🧪 Jogo de teste — não foi gravado nos resultados.' : sala ? 'O relógio Android envia o resultado para o site.' : j.enviado ? '✅ Enviado para o site' : '⚠️ Ainda não enviado (sem rede?)'}</p>
      ${j.enviado || sala ? '' : '<button class="prim" id="m-env">Enviar agora</button>'}
      <div class="mlista" style="text-align:left">${j.eventos.map((ev) => `<div>${minuto(ev.t)} ${descr(ev)}</div>`).join('')}</div>
      <button id="m-novo" style="margin-top:16px">${sala ? 'Sair deste jogo' : 'Novo jogo'}</button></div>`;
    el.querySelector('#m-env')?.addEventListener('click', enviar);
    el.querySelector('#m-novo').onclick = () => {
      if (sala) return sala.sair();
      if (!j.enviado && !confirm('Este jogo ainda não foi enviado. Apagar mesmo?')) return;
      j = novoJogo(null); salvar(); render();
    };
  }

  // ---------- relógio interno: tempos, alarmes ----------
  const timer = setInterval(() => {
    if (!el.isConnected) { clearInterval(timer); try { wake?.release(); } catch {} return; }
    if (j.fase !== 'jogo') return;
    let mudou = false;
    if (!j.pausadoEm) {
      const t = decorrido(j);
      for (const e of ['B', 'P']) {
        const b = j.baliza[e];
        if (!b || b.fixo) continue;
        const aviso = avisoGR();
        if (!b.expirou && b.dur * 60000 - (t - b.inicio) <= 0) { b.expirou = true; salvar(); if (aviso) bip(); ultimoAlarme[e] = Date.now(); mudou = true; }
        else if (aviso && b.expirou && Date.now() - (ultimoAlarme[e] || 0) > 15000) { bip(); ultimoAlarme[e] = Date.now(); }
        if (aviso && b.expirou && !modal && !abertos.has(`${e}-${b.inicio}`)) { abertos.add(`${e}-${b.inicio}`); modal = { tipo: 'gr', e, auto: true }; mudou = true; }
      }
    }
    // Redesenhar tudo a cada segundo trocava os botões debaixo do dedo (toques perdidos):
    // só se redesenha quando muda alguma coisa; no resto do tempo só mudam os números.
    if (mudou && (!modal || modal.tipo === 'gr')) render(); else tiquetaque();
  }, 1000);
  function tiquetaque() {
    const t = decorrido(j), tp = el.querySelector('#m-tempo');
    if (tp && !j.pausadoEm) tp.textContent = mmss(t);
    el.querySelectorAll('[data-gr]').forEach((bt) => {
      const b = j.baliza[bt.dataset.gr]; if (!b || b.fixo) return;
      const resta = b.dur * 60000 - (t - b.inicio);
      bt.querySelector('b').textContent = b.expirou ? 'TROCA!' : mmss(resta);
      bt.classList.toggle('alerta', b.expirou || resta < 30000);
    });
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && j.fase === 'jogo') pedirEcraLigado(); });
  // Vindo de "Abrir o marcador com estas equipas": carrega-as já (nunca por cima de um jogo a decorrer ou por enviar).
  if (opts.carregarJa && (j.fase === 'prep' || (j.fase === 'fim' && j.enviado))) { carregar(); return; }
  if (j.fase === 'jogo') pedirEcraLigado();
  render();
}
