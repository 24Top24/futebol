// Cálculo das cartas e gerador de equipas (puro, sem acesso a dados).

export const AREAS = [
  { k: 'rem', nome: 'Remate', ab: 'REM', peso: 1 },
  { k: 'pas', nome: 'Passe', ab: 'PAS', peso: 1 },
  { k: 'tec', nome: 'Técnica', ab: 'TEC', peso: 1 },
  { k: 'def', nome: 'Defesa', ab: 'DEF', peso: 1 },
  { k: 'for', nome: 'Físico/Força', ab: 'FOR', peso: 0.8 },
  { k: 'sta', nome: 'Stamina', ab: 'STA', peso: 1 },
  { k: 'gr', nome: 'Guarda-redes', ab: 'GR', peso: 0.6 },
];
export const MIN_VOTOS = 3; // abaixo disto a área é "provisória"
// Jogador importado de outra liga (emprestado, ou pessoa das 👥 Contas; Rui, 01/01/2027): valem as pontuações que trouxe até ter
// 5 votos nesta liga; a partir daí só contam os votos desta. Fica marcado com players.desde quando passa a jogador.
export const MIN_VOTOS_IMPORTADO = 5;
export const foiImportado = (p) => !!(p.desde || p.emprestado);
const minVotosDe = (p) => (foiImportado(p) ? MIN_VOTOS_IMPORTADO : MIN_VOTOS);
export const NIVEIS = [
  { v: 1, nome: 'Fraco', pct: 0.2 },
  { v: 2, nome: 'Médio', pct: 0.5 },
  { v: 3, nome: 'Bom', pct: 0.75 },
  { v: 4, nome: 'Muito bom', pct: 0.9 },
];

// Média aparada: com ≥5 votos corta o mais alto e o mais baixo. vals = números ou [nota, peso].
export function mediaAparada(vals) {
  if (!vals.length) return null;
  const v = vals.map((x) => (Array.isArray(x) ? x : [x, 1])).sort((a, b) => a[0] - b[0]);
  const u = v.length >= 5 ? v.slice(1, -1) : v;
  const w = u.reduce((a, [, p]) => a + p, 0);
  return u.reduce((a, [n, p]) => a + n * p, 0) / w;
}

// Peso de um voto (decisão do Rui, 20/10/2026): conta mais quem joga com/contra o votado (viu-o jogar).
// Pontos de convívio do par: +1 por jogo juntos (mesma equipa ou contra), até 10;
// −0,5 por cada jogo em que QUEM VOTA joga e o votado não está (lesionado/parado não perde nada), até 0.
// Peso = 20 % + 6 % por ponto → 20 % (nunca jogaram) … 80 % (10 jogos juntos). Sobe em 10 jogos, desce em 20.
export const PESO = { min: 0.2, max: 0.8, sobe: 1, desce: 0.5, teto: 10 };
export const pesoVoto = (pts) => PESO.min + (PESO.max - PESO.min) * Math.min(pts, PESO.teto) / PESO.teto;

// Pontos de convívio de cada par, jogo a jogo por ordem de data. Devolve P[votante][votado].
export function pontosConvivio(jogos) {
  const P = {}, vistos = new Set(), todos = new Set(), nj = {};
  let total = 0;
  const ord = [...jogos].sort((a, b) => (a.inicioEpoch || 0) - (b.inicioEpoch || 0));
  for (const j of ord) {
    const chave = j.gameId || j.id;
    if (chave && vistos.has(chave)) continue;
    if (chave) vistos.add(chave);
    const ids = [...(j.brancos || []), ...(j.pretos || [])].map((x) => (typeof x === 'string' ? x : x.id)).filter(Boolean);
    const aqui = new Set(ids);
    ids.forEach((x) => todos.add(x));
    total++; for (const x of aqui) nj[x] = (nj[x] || 0) + 1;
    for (const a of aqui) for (const b of todos) {
      if (a === b) continue;
      const v = (P[a] ||= {})[b] || 0;
      P[a][b] = aqui.has(b) ? Math.min(PESO.teto, v + PESO.sobe) : Math.max(0, v - PESO.desce);
    }
  }
  // assiduidade (para o peso do voto, pesoVoto2): jogos de cada um e total de jogos — escondidos (não aparecem a percorrer P)
  Object.defineProperty(P, '__jogos', { value: nj, enumerable: false });
  Object.defineProperty(P, '__total', { value: total, enumerable: false });
  return P;
}

// Quantos jogos cada par jogou junto (mesma equipa ou contra). jogos: [{ id, gameId?, brancos, pretos }] com ids ou {id}.
export function contarConvivio(jogos) {
  const C = {}, vistos = new Set();
  for (const j of jogos) {
    const chave = j.gameId || j.id;
    if (chave && vistos.has(chave)) continue;
    if (chave) vistos.add(chave);
    const ids = [...(j.brancos || []), ...(j.pretos || [])].map((x) => (typeof x === 'string' ? x : x.id)).filter(Boolean);
    for (const a of ids) for (const b of ids) if (a !== b) { (C[a] ||= {})[b] = (C[a][b] || 0) + 1; }
  }
  return C;
}

// Overall de um jogador de campo: sem a nota de GR (Rui, 02/11 — a baliza não conta para a pontuação global).
// Quem só joga à baliza tem o overall = nota de GR (ver calcularCartas).
export function overallDe(stats) {
  let s = 0, p = 0;
  for (const a of AREAS) if (a.k !== 'gr' && stats[a.k] != null) { s += stats[a.k] * a.peso; p += a.peso; }
  return p ? Math.round((s / p) * 10) : null;
}

// Cartas guardadas (minhacarta) antes da v126 (02/11) têm o overall ainda com o GR, e só se regravam quando o admin dessa liga abre
// o Admin. Por isso o número mostrado calcula-se sempre das áreas guardadas; quem só joga à baliza (posição GR) fica como está.
const SEM_GR_DESDE = Date.UTC(2026, 10, 2, 23, 16);
export function cartaSemGR(mc) {
  if (!mc?.carta?.stats || mc.carta.posicao === 'GR') return mc;
  const antiga = (mc.ts || 0) < SEM_GR_DESDE;
  // fotos do mês e referência das setas: { ov, st } com as áreas em 0–100
  const foto = (f) => (f?.st && f.ov != null ? { ...f, ov: overallDe(Object.fromEntries(Object.entries(f.st).map(([k, v]) => [k, v == null ? null : v / 10]))) ?? f.ov } : f);
  return { ...mc, carta: { ...mc.carta, overall: overallDe(mc.carta.stats) ?? mc.carta.overall },
    ...(mc.hist ? { hist: mc.hist.map((h) => (antiga || h.mes < '2026-11' ? foto(h) : h)) } : {}),
    ...(mc.ref && antiga ? { ref: foto(mc.ref) } : {}) };
}

function percentil(arr, q) {
  if (!arr.length) return 6;
  const v = [...arr].sort((a, b) => a - b);
  const i = (v.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}

// ---------- Peso de cada voto, versão 2 (Rui, 17/11: "quem joga e joga com essa pessoa conta até 4 ou 5 vezes mais") ----------
// w = 1 + (máx − 1) · q, q = ½·min(1, pontos de convívio do par / 5) + ½·min(1, jogos de quem vota / 60 % dos jogos da liga).
// Quem nunca aparece = 1; quem vem sempre e já jogou ≥5 vezes com o votado = 4,5; vem sempre mas nunca com ele = 2,75.
// Estudo offline (C:\Claude_Pessoal\futebolada\dados-algoritmos, RELATORIO.md): neutro nas cartas (vota-se sobretudo em quem se
// conhece), mas é o que o Rui pediu e não piora nada.
export const PESO2 = { max: 4.5, ptsCheio: 5, assidCheia: 0.6 };
export function pesoVoto2(pts, jogosVotante, jogosLiga) {
  const gRef = Math.max(1, Math.ceil(PESO2.assidCheia * (jogosLiga || 0)));
  return 1 + (PESO2.max - 1) * (0.5 * Math.min(1, (pts || 0) / PESO2.ptsCheio) + 0.5 * Math.min(1, (jogosVotante || 0) / gRef));
}
// Jogos de cada um e total de jogos: vêm escondidos no objeto do convívio (pontosConvivio põe-nos lá), para não mudar quem chama.
export const assiduidadeDe = (convivio) => ({ jogos: convivio?.__jogos || {}, total: convivio?.__total || 0 });

// ---------- Modelo de avaliadores (Rui, 18/11: "aplica o novo método estatístico às cartas") ----------
// Cada nota dada = nível do jogador × escala de quem vota + viés de quem vota + erro   (efeitos aleatórios cruzados, tipo
// "peer assessment" de Piech et al. 2013, com robustez de Huber). O que isto corrige:
//  • viés: quem vota sempre alto ou sempre baixo deixa de puxar as notas para cima/baixo;
//  • escala: quem usa só 6–8 e quem usa 2–10 passam a contar o mesmo;
//  • fiabilidade: quem concorda com o consenso nos jogadores em que votou pesa mais; quem não concorda pesa menos;
//  • votos planos (todos iguais): a escala dá ~0 → não informa as diferenças (sem regra fixa: o modelo mede-o);
//  • votos fora do normal (amigos/rivais): contam menos (Huber, k = 1,5);
//  • poucos votos: a nota é puxada para o meio até haver informação (encolhimento).
// O "votante típico" (o nível da escala) é a MEDIANA dos votantes que distinguem os jogadores. Testes offline: o erro da carta
// face ao nível verdadeiro desce ~8 % e votantes falsos (1 ou 10 a todos, combinados, amigos) mexem ≤ 1 ponto nos outros.
export const MODELO = { minVotantes: 5, iter: 200, huber: 1.5, nu: 12, sPrior: 0.5, sMax: 2 };
const mediaL = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const medianaP = (xs, ws) => { const o = xs.map((x, i) => [x, ws[i]]).sort((a, b) => a[0] - b[0]); const T = ws.reduce((s, x) => s + x, 0); let acc = 0;
  for (const [x, p] of o) { acc += p; if (acc >= T / 2) return x; } return o.length ? o[o.length - 1][0] : 0; };
// obs: [{ v (quem vota), t (votado), a (área), y (nota 1–10), p0 (peso do voto) }] → { stats: { t: { área: nota } } } ou null
function modeloAvaliadores(obs) {
  const K = AREAS.map((a) => a.k), M = MODELO;
  if (!obs.length) return null;
  const pm = mediaL(obs.map((o) => o.p0)); for (const o of obs) { o.p0 /= pm; o.h = 1; }
  const T = [...new Set(obs.map((o) => o.t))], V = [...new Set(obs.map((o) => o.v))];
  const mu = {}; for (const a of K) mu[a] = mediaL(obs.filter((o) => o.a === a).map((o) => o.y));
  const b = Object.fromEntries(T.map((t) => [t, Object.fromEntries(K.map((a) => [a, 0]))]));
  const c = Object.fromEntries(V.map((v) => [v, 0])), s = Object.fromEntries(V.map((v) => [v, 1])), s2v = Object.fromEntries(V.map((v) => [v, 1]));
  let se2 = 1, sc2 = 0.5; const sb2 = Object.fromEntries(K.map((a) => [a, 1]));
  const porT = {}, porV = {}, porA = {}; for (const o of obs) { (porT[o.t + '|' + o.a] ||= []).push(o); (porV[o.v] ||= []).push(o); (porA[o.a] ||= []).push(o); }
  const prec = (o) => (o.p0 * o.h) / s2v[o.v];
  const res = (o) => o.y - mu[o.a] - s[o.v] * b[o.t][o.a] - c[o.v];
  const resF = (o) => o.y - mu[o.a] - b[o.t][o.a] - c[o.v];   // fiabilidade = concordância com o consenso (escala 1)
  const post = {};
  for (let it = 0; it < M.iter; it++) {
    let mexeu = 0;
    for (const key in porT) { const os = porT[key], i = key.lastIndexOf('|'), t = key.slice(0, i), a = key.slice(i + 1); let num = 0, den = 0;
      for (const o of os) { const p = prec(o); num += p * s[o.v] * (o.y - mu[a] - c[o.v]); den += p * s[o.v] ** 2; }
      const nb = num / (den + 1 / sb2[a]); mexeu = Math.max(mexeu, Math.abs(nb - b[t][a])); b[t][a] = nb; post[key] = 1 / (den + 1 / sb2[a]); }
    for (const v in porV) { const os = porV[v];
      let num = 0, den = 0; for (const o of os) { const p = prec(o); num += p * (o.y - mu[o.a] - s[v] * b[o.t][o.a]); den += p; }
      c[v] = num / (den + 1 / sc2);
      let n2 = 0, d2 = 0; for (const o of os) { const p = prec(o), bb = b[o.t][o.a]; n2 += p * bb * (o.y - mu[o.a] - c[v]); d2 += p * bb * bb; }
      s[v] = Math.max(0, Math.min(M.sMax, (n2 + 1 / M.sPrior ** 2) / (d2 + 1 / M.sPrior ** 2))); }
    // âncora: votante típico = mediana simples do viés (cada votante conta min(1, escala): quem não distingue não define o nível)
    const cm = medianaP(V.map((v) => c[v]), V.map((v) => Math.min(1, s[v]) + 1e-6));
    for (const v of V) c[v] -= cm; for (const a of K) mu[a] += cm;
    for (const a of K) { let n = 0, d = 0; for (const o of porA[a] || []) { const p = prec(o); n += p * (o.y - s[o.v] * b[o.t][a] - c[o.v]); d += p; } if (d) mu[a] = n / d; }
    let r2 = 0, pw = 0; for (const o of obs) { r2 += o.p0 * o.h * res(o) ** 2; pw += o.p0 * o.h; }
    se2 = Math.max(0.05, r2 / pw);
    for (const v in porV) { let rr = 0, ww = 0; for (const o of porV[v]) { rr += o.p0 * o.h * resF(o) ** 2; ww += o.p0 * o.h; }
      s2v[v] = Math.max(0.5 * se2, Math.min(2 * se2, (rr + M.nu * se2) / (ww + M.nu))); }   // fiabilidade entre ½ e 2× a do grupo
    for (const o of obs) { const z = Math.abs(res(o)) / Math.sqrt(s2v[o.v]); o.h = z <= M.huber ? 1 : M.huber / z; }
    for (const a of K) { const ks = Object.keys(post).filter((x) => x.endsWith('|' + a)); if (ks.length) sb2[a] = Math.max(0.01, mediaL(ks.map((x) => b[x.slice(0, x.lastIndexOf('|'))][a] ** 2 + post[x]))); }
    sc2 = Math.max(0.01, mediaL(V.map((v) => c[v] ** 2)) + 0.01);
    if (it > 30 && mexeu < 1e-5) break;
  }
  // a nota sai na escala do votante típico: μ + s_típico·b (s_típico = mediana da escala de quem distingue os jogadores)
  const sInf = V.map((v) => s[v]).filter((x) => x > 0.3);
  if (sInf.length < M.minVotantes) return null;   // poucos votantes que distinguem: o modelo não tem onde se apoiar
  const sTip = medianaP(sInf, sInf.map(() => 1));
  const stats = {}; for (const t of T) { stats[t] = {}; for (const a of K) if (porT[t + '|' + a]) stats[t][a] = mu[a] + sTip * b[t][a]; }
  return { stats, vies: c, escala: s, votantes: V.length };
}
// O mesmo (votes, convivio) dá sempre o mesmo modelo: guarda-se para as chamadas seguintes (o admin chama calcularCartas várias vezes).
const _memo = new WeakMap();
function modeloDosVotos(votes, convivio) {
  const porConv = _memo.get(votes) || new WeakMap(); _memo.set(votes, porConv);
  const k = convivio && typeof convivio === 'object' ? convivio : _semConv;
  if (porConv.has(k)) return porConv.get(k);
  const { jogos, total } = assiduidadeDe(convivio), obs = [];
  for (const v of votes) for (const [t, r] of Object.entries(v.r || {})) {
    if (!r || r.skip || t === v.voter) continue;   // nunca conta voto em si próprio
    const p0 = pesoVoto2(convivio?.[v.voter]?.[t] || 0, jogos[v.voter] || 0, total);
    for (const a of AREAS) if (typeof r[a.k] === 'number') obs.push({ v: v.voter, t, a: a.k, y: r[a.k], p0 });
  }
  const m = modeloAvaliadores(obs); porConv.set(k, m); return m;
}
const _semConv = {};

// players: [{id,nome,convidado,nivel,...}], votes: [{voter, r:{targetId:{skip}|{rem..}}}], convivio = pontosConvivio(jogos)
// opts.fora = { id: { ov, stats? } }: o que a pessoa traz das outras ligas (0–100 e, se houver, cada área 1–10) — só enquanto
// não tem votos que cheguem aqui. Com stats a carta é normal (importada: true, sem «estimada»); só com ov é estimada.
// opts.metodo = 'media' força o cálculo antigo (média aparada pesada) — usado também quando há menos de MODELO.minVotantes votantes.
export function calcularCartas(players, votes, convivio = {}, opts = {}) {
  const cartas = {};
  const mod = opts.metodo === 'media' ? null : modeloDosVotos(votes, convivio);
  const { jogos: jogosV, total: jogosL } = assiduidadeDe(convivio);
  for (const p of players) {
    const st = {}, n = {};
    let conhecem = 0;
    for (const a of AREAS) {
      const vals = [];
      for (const v of votes) {
        if (v.voter === p.id) continue; // nunca conta voto em si próprio
        const r = v.r && v.r[p.id];
        if (r && !r.skip && typeof r[a.k] === 'number') vals.push([r[a.k], pesoVoto2(convivio[v.voter]?.[p.id] || 0, jogosV[v.voter] || 0, jogosL)]);
      }
      // Quem só joga à baliza (soGR) é um caso à parte na área de GR: o modelo puxá-lo-ia para a média de GR dos jogadores de
      // campo (no World Crap, 91 → 81). Aí fica a média aparada de sempre; as outras áreas dele seguem o modelo.
      const soGRgr = p.soGR && a.k === 'gr';
      st[a.k] = mod && !soGRgr ? (vals.length ? mod.stats[p.id]?.[a.k] ?? mediaAparada(vals) : null) : mediaAparada(vals);
      n[a.k] = vals.length;
    }
    for (const v of votes) { const r = v.r && v.r[p.id]; if (r && !r.skip) conhecem++; }
    const provisoria = AREAS.some((a) => n[a.k] < minVotosDe(p));
    cartas[p.id] = { id: p.id, stats: st, n, conhecem, provisoria, overall: overallDe(st), metodo: mod ? 'modelo' : 'media' };
  }
  // Convidados com nota provisória (1–10): igual em todas as áreas sem votos suficientes.
  for (const p of players) {
    const c = cartas[p.id];
    const F = p.notaFixa ? null : opts.fora?.[p.id], min = minVotosDe(p);
    const nota = F?.ov != null ? F.ov / 10 : notaDe(p);
    if (nota == null) continue;
    const faltam = AREAS.filter((a) => c.n[a.k] < min || p.notaFixa);
    if (!faltam.length) continue;   // já tem os votos todos nesta liga: a nota de partida deixa de contar
    if (F?.stats) {
      for (const a of faltam) c.stats[a.k] = F.stats[a.k] ?? nota;
      c.overall = overallDe(c.stats); c.importada = true; c.provisoria = false;
      continue;
    }
    // notaFixa (Rui, 09/11): a nota geral dada pelo admin manda sobre os votos (Cê Erre Setes, notas do print da outra app).
    for (const a of faltam) c.stats[a.k] = nota;
    c.overall = overallDe(c.stats);
    c.estimada = true;
  }
  // Convidados e jogadores sem votos suficientes: nível dado pelo admin → percentil do grupo.
  const base = Object.values(cartas).filter((c) => !c.provisoria && !c.estimada && !c.importada);
  for (const p of players) {
    const c = cartas[p.id];
    if (c.importada || c.estimada || notaDe(p) != null || !(p.convidado || (c.provisoria && p.nivel))) continue;
    const nv = NIVEIS.find((x) => x.v === Number(p.nivel)) || NIVEIS[1];
    for (const a of AREAS) {
      if (c.n[a.k] >= MIN_VOTOS) continue;
      const ref = base.map((b) => b.stats[a.k]).filter((x) => x != null);
      c.stats[a.k] = ref.length ? percentil(ref, nv.pct) : 4 + nv.v; // sem grupo ainda: escala fixa
    }
    c.overall = overallDe(c.stats);
    c.estimada = true;
  }
  // 🧤 Só joga à baliza (Rui, 31/10): carta de GR — a posição é sempre GR e as áreas são as normais, mas o overall é só a nota de GR.
  const soGR = new Set(players.filter((p) => p.soGR).map((p) => p.id));
  posicoes(Object.values(cartas).filter((c) => !soGR.has(c.id)));
  for (const id of soGR) { const c = cartas[id]; if (!c) continue; c.posicao = 'GR'; c.soGR = true; if (c.stats.gr != null) c.overall = Math.round(c.stats.gr * 10); }
  return cartas;
}

// Nota do convidado em escala 1–10 (internamente). nota100 = 0–100 (novo); notaConvidado = 1–10 (antigo).
export function notaDe(p) {
  if (p.nota100 != null && p.nota100 !== '') return Math.max(0, Math.min(100, Number(p.nota100))) / 10;
  return p.notaConvidado ? Number(p.notaConvidado) : null;
}

// Posição indicativa pelo PERFIL de cada um (onde se destaca face às suas próprias notas), não pelo nível.
// Cada área é posta na escala do grupo (desvios-padrão) e tira-se a média do próprio jogador.
// Médio = o perfil de médio é o melhor, ou não pende claramente nem para a defesa nem para o ataque.
// Stamina conta para médio (muito) e avançado (pouco); quase nada para defesa (decisão do Rui, 14/10).
export const POSICOES = [
  { k: 'DEF', nome: 'Defesa', pesos: { def: 0.65, for: 0.25, pas: 0.1 } },
  { k: 'MED', nome: 'Médio', pesos: { pas: 0.35, sta: 0.35, tec: 0.2, def: 0.1 } },
  { k: 'AVA', nome: 'Avançado', pesos: { rem: 0.55, tec: 0.3, sta: 0.1, for: 0.05 } },
  { k: 'GR', nome: 'Guarda-redes', pesos: {} },   // só para quem "só joga à baliza" (não se calcula pelas áreas)
];
const LIMIAR_MED = 0.3;
function posicoes(lista) {
  const AR = ['rem', 'pas', 'tec', 'def', 'for', 'sta'];
  const ok = lista.filter((c) => AR.every((a) => c.stats[a] != null));
  if (ok.length < 3) return;
  const est = Object.fromEntries(AR.map((a) => {
    const v = ok.map((c) => c.stats[a]); const m = v.reduce((x, y) => x + y, 0) / v.length;
    return [a, { m, dp: Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / v.length) || 1 }];
  }));
  for (const c of ok) {
    const z = Object.fromEntries(AR.map((a) => [a, (c.stats[a] - est[a].m) / est[a].dp]));
    const mz = AR.reduce((s, a) => s + z[a], 0) / AR.length;
    const sc = Object.fromEntries(POSICOES.map((P) => [P.k, Object.entries(P.pesos).reduce((s, [a, w]) => s + (z[a] - mz) * w, 0)]));
    const d = sc.AVA - sc.DEF;
    c.posicao = (sc.MED >= sc.AVA && sc.MED >= sc.DEF) || Math.abs(d) < LIMIAR_MED ? 'MED' : d > 0 ? 'AVA' : 'DEF';
  }
}

export function tier(ov) {
  if (ov == null) return 'sem';
  if (ov >= 80) return 'ouro-raro';
  if (ov >= 70) return 'ouro';
  if (ov >= 60) return 'prata';
  return 'bronze';
}

// Gera equipas equilibradas testando todas as divisões (126 com 10 jogadores).
// anteriores: [[brancos],[pretos]] de jogos passados (penaliza repetir).
// restr (opcional): { separar: [[a,b]], juntar: [[a,b,c]], cor: { id: 'B'|'P' } } — regras obrigatórias.
// restr.A (equipas à mão, Rui 01/11): os Brancos já escolhidos (os outros são os Pretos); só se calcula o cartão (médias, GR fixo).
// Devolve A = Brancos, B = Pretos.
// Lado de início (Rui, 28/10): quem começa do lado dos balneários. Não há troca de campo, por isso fica para o jogo todo
// e diz sempre quem ataca para que baliza (heatmap, sprints). Sorteado ao escolher as equipas.
export const sortearLado = () => ({ B: Math.random() < 0.5 ? 'balnearios' : 'oposto' });
export const textoLado = (l) => (l?.B ? `🚪 Lado dos balneários: ${l.B === 'balnearios' ? '⚪ Brancos' : '⚫ Pretos'} · à baliza do outro lado: ${l.B === 'balnearios' ? '⚫ Pretos' : '⚪ Brancos'}` : '');

// A mesma divisão dá sempre a mesma chave, troquem-se ou não as cores.
export const chaveEquipas = (A, B) => [A, B].map((x) => [...x].sort().join(',')).sort().join('|');
// Duplas repetidas: λ por cada vez que o par foi da mesma equipa nos últimos `jogos` jogos, com decaimento por jogo.
// Estudo offline (150 épocas simuladas da Futebolada semanal): colegas diferentes em cada 5 jogos 60 % → 64 % (o teto ronda 65–70 %,
// porque nem todos vêm sempre), duplas "sempre juntas" 7 % → 3 %, adversários de sempre 6 % → 2 %; equilíbrio verdadeiro +3 %.
// Escala do custo: 1 ponto de diferença na média das equipas custa 15.
export const DUPLAS = { jogos: 5, lambda: 15, decai: 0.85 };
const parDe = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
export function pesoDuplas(recentes) {
  const W = {};
  recentes.slice(0, DUPLAS.jogos).forEach(([pb, pp], i) => {
    const w = DUPLAS.decai ** i;
    for (const eq of [pb || [], pp || []]) for (let x = 0; x < eq.length; x++) for (let y = x + 1; y < eq.length; y++) { const k = parDe(eq[x], eq[y]); W[k] = (W[k] || 0) + w; }
  });
  return W;
}
export function gerarEquipas(ids, cartas, anteriores = [], top = 3, restr = {}) {
  const N = ids.length, metade = Math.floor(N / 2);
  if (N < 2) return [];
  const { juntar = [], cor = {} } = restr;
  // Guarda-redes fixos (só jogam na baliza, Rui 31/10): soGR = ids marcados no plantel. Com dois, ficam um em cada equipa.
  const fixos = (restr.soGR || []).filter((id) => ids.includes(id));
  const separar = [...(restr.separar || []), ...(fixos.length >= 2 ? [[fixos[0], fixos[1]]] : [])];
  const fixo = new Set(fixos.slice(0, 2));
  // O GR não conta para equilibrar (decisão do Rui, 14/10): overall recalculado sem a área GR
  // (mantendo ajustes feitos ao overall, como a forma/Elo).
  const semGR = AREAS.filter((a) => a.k !== 'gr');
  const ovSemGR = (c) => {
    if (!c || c.overall == null) return 60;
    let s = 0, p = 0;
    for (const a of semGR) if (c.stats[a.k] != null) { s += c.stats[a.k] * a.peso; p += a.peso; }
    // a carta de quem só joga à baliza tem o overall = nota de GR; a base para os ajustes (Elo) é essa
    const base = c.soGR && c.stats.gr != null ? Math.round(c.stats.gr * 10) : overallDe(c.stats);
    return p ? c.overall - (base ?? c.overall) + (s / p) * 10 : c.overall;
  };
  const val = (id, k) => (k === 'ov' ? ovSemGR(cartas[id]) : (cartas[id]?.stats[k] ?? 6) * 10);
  const somar = (eq, k) => eq.reduce((s, id) => s + val(id, k), 0);
  // Força de uma equipa = a MÉDIA dos jogadores de campo (Rui, 31/10): o GR fixo não conta (os "90" dele não entram);
  // com 1 GR fixo compara-se a média dos 4 de campo dessa equipa com a média dos 5 da outra (que rodam na baliza).
  //  (A stamina já não desconta: as contas têm de bater com as notas mostradas — Rui, 01/11.)
  // Para os custos ficarem na mesma escala de sempre, a média multiplica-se pelo tamanho da equipa.
  // Sem nenhum GR fixo no jogo, isto dá o mesmo resultado de sempre.
  const comFixo = fixo.size > 0;
  const media = (L, f) => (L.length ? L.reduce((s, id) => s + f(id), 0) / L.length : 0);
  const naBaliza = (eq) => eq.find((id) => fixo.has(id));
  const forcaMedia = (eq) => { const g = naBaliza(eq); return g ? media(eq.filter((id) => id !== g), (id) => nota[id]) : media(eq, (id) => val(id, 'ov')); };
  const forca = (eq) => (comFixo ? forcaMedia(eq) * metade : somar(eq, 'ov'));
  // O melhor GR dos que rodam (o 2.º melhor dos 10, depois do fixo) deve ficar na equipa SEM GR fixo: assim, quando ele
  // estiver na baliza, as duas equipas têm os dois melhores guarda-redes.
  const melhorRoda = comFixo && fixo.size === 1 ? ids.filter((id) => !fixo.has(id)).sort((a, b) => val(b, 'gr') - val(a, 'gr'))[0] : null;
  // Áreas (remate, passe…): também pela média dos de campo (sem o GR fixo).
  const somarCampo = (eq, k) => {
    if (!comFixo) return somar(eq, k);
    const g = naBaliza(eq);
    return media(g ? eq.filter((id) => id !== g) : eq, (id) => val(id, k)) * metade;
  };
  const ok = (A, B) => {
    if (restr.A) return true;
    const sA = new Set(A);
    if (separar.some(([a, b]) => sA.has(a) === sA.has(b))) return false;
    if (juntar.some((g) => g.some((x) => sA.has(x) !== sA.has(g[0])))) return false;
    return Object.entries(cor).every(([id, c]) => (c === 'B') === sA.has(id));
  };
  const res = [];
  // restr.recentes = [[brancos], [pretos]] dos últimos jogos, o MAIS RECENTE PRIMEIRO (só se usam os DUPLAS.jogos primeiros).
  const pesoDupla = restr.recentes?.length ? pesoDuplas(restr.recentes) : null;
  // 🎲 Outras opções (Rui, 17/11): divisões já mostradas nesta sessão (restr.excluir = chaves de chaveEquipas) ficam de fora.
  const excluir = new Set(restr.excluir || []);
  // A nota de campo de cada um (sem a área GR; com a forma, se vier nas cartas). O GR fixo mostra a nota de GR.
  const nota = Object.fromEntries(ids.map((id) => [id, fixo.has(id) && cartas[id]?.stats.gr != null ? Math.round(cartas[id].stats.gr * 10) : Math.round(val(id, 'ov'))]));
  const avaliar = (A0) => {
    const B0 = ids.filter((x) => !A0.includes(x));
    // ids[0] fica sempre do mesmo lado para não repetir divisões; as cores decidem-se aqui.
    const [A, B] = ok(A0, B0) ? [A0, B0] : ok(B0, A0) ? [B0, A0] : [null, null];
    if (!A || excluir.has(chaveEquipas(A, B))) return;
    let custo = 3 * Math.abs(forca(A) - forca(B));
    let ganhaA = 0, ganhaB = 0;
    for (const a of semGR) {
      const d = somarCampo(A, a.k) - somarCampo(B, a.k);
      custo += 0.5 * Math.abs(d);
      if (d > metade) ganhaA++; else if (d < -metade) ganhaB++;   // ganha a área: média da equipa mais de 1 ponto acima
    }
    // Domínio (Rui, 17/11, ligeiro): uma equipa que ganha mais de 3 das 6 áreas paga 4 por cada uma a mais. Estudo offline
    // (dados-algoritmos, custo C5L): com a forma ligada, as opções com 5–6 áreas para a mesma equipa quase desaparecem.
    custo += 4 * Math.max(0, Math.max(ganhaA, ganhaB) - 3);
    if (melhorRoda) { const comG = A.some((id) => fixo.has(id)) ? A : B; if (comG.includes(melhorRoda)) custo += 15; }   // preferência, não obrigação
    // 👥 Duplas repetidas (Rui, 18/11: "todos a jogar com todos ao longo de 5 jogos"): cada par de colegas paga λ por cada vez que
    // já foi da mesma equipa nos últimos 5 jogos (o mais recente pesa 1, o anterior 0,85, …).
    if (pesoDupla) for (const eq of [A, B]) for (let i = 0; i < eq.length; i++) for (let j = i + 1; j < eq.length; j++) custo += DUPLAS.lambda * (pesoDupla[parDe(eq[i], eq[j])] || 0);
    for (const [pa, pb] of anteriores) {
      const sA = new Set(A);
      if (Math.max(pa.filter((x) => sA.has(x)).length, pb.filter((x) => sA.has(x)).length) === metade) custo += 40;
    }
    // ovA/ovB = média simples das notas de campo (nota[id], o que o cartão mostra ao lado de cada nome; sem o GR fixo) — dá para
    // conferir à mão; é o mesmo que o gerador equilibra.
    const campo = (eq) => { const g = naBaliza(eq); return g ? eq.filter((id) => id !== g) : eq; };
    res.push({ A, B, custo, nota, ovA: media(campo(A), (id) => nota[id]), ovB: media(campo(B), (id) => nota[id]),
      ...(comFixo ? { grFixo: { A: A.find((id) => fixo.has(id)) || null, B: B.find((id) => fixo.has(id)) || null } } : {}) });
  };
  const rec = (start, esc) => {
    if (esc.length === metade - 1) return avaliar([ids[0], ...esc]);
    for (let i = start; i < N; i++) rec(i + 1, [...esc, ids[i]]);
  };
  if (restr.A) { avaliar(restr.A.filter((id) => ids.includes(id))); return res; }
  rec(1, []);
  res.sort((a, b) => a.custo - b.custo);
  return res.slice(0, top);
}

// Resultado de um jogo: placar dado à mão (fechar jogo) ou contado pelos golos registados.
// vencedor: 'B' | 'P' | 'E' — num jogo fechado sem golos conta só quem ganhou.
export const placarDe = (j) => j.placar || { B: (j.eventos || []).filter((x) => x.equipa === 'B').length, P: (j.eventos || []).filter((x) => x.equipa === 'P').length };
export const vencedorDe = (j) => { if (j.vencedor) return j.vencedor; const p = placarDe(j); return p.B > p.P ? 'B' : p.B < p.P ? 'P' : 'E'; };
// O que mostrar no lugar dos golos: número, ou V/E/D num jogo fechado sem golos.
export const marcaDe = (j, e) => (j.semGolos ? (vencedorDe(j) === 'E' ? 'E' : vencedorDe(j) === e ? 'V' : 'D') : placarDe(j)[e]);

// ---------- Elo de equipa ("forma") ----------
// Ponto de partida = a carta (10 pontos de overall = 100 de Elo). Cada jogo mexe só na "forma" de cada um:
// quem ganha mais do que as cartas previam sobe, quem perde contra o previsto desce. Diferença de golos pesa (log2).
// Desligado por defeito nas equipas: o admin liga no separador Equipas ("Ajustar pela forma").
// O Elo nunca substitui as pontuações: o ajuste ao overall está limitado a maxPct do próprio overall (decisão do Rui, 21/10).
export const ELO = { k: 24, escala: 10, limite: 150, maxPct: 0.10 };
// Pontos de overall a somar pela forma (com o teto de maxPct). Ex.: carta 70, forma +150 → +7 (e não +15).
export const ajusteElo = (overall, forma) => {
  if (overall == null || !forma) return 0;
  const teto = ELO.maxPct * overall;
  return Math.max(-teto, Math.min(teto, forma / ELO.escala));
};

// jogos: [{fase:'fim', inicioEpoch, brancos:[{id,nome}], pretos:[...], eventos:[{equipa}]}] (formato do relógio/marcador)
export function calcularElo(jogos, cartas = {}) {
  const F = {};
  const base = (id) => 1000 + ((cartas[id]?.overall ?? 60) - 60) * ELO.escala;
  const lin = (p) => (F[p.id] ||= { id: p.id, nome: p.nome, forma: 0, jogos: 0, ultimo: 0 });
  const ord = jogos.filter((j) => j?.fase === 'fim' && j.brancos?.length && j.pretos?.length)
    .sort((a, b) => (a.inicioEpoch || 0) - (b.inicioEpoch || 0));
  for (const j of ord) {
    const B = j.brancos.map(lin), P = j.pretos.map(lin);
    const media = (eq) => eq.reduce((s, x) => s + base(x.id) + x.forma, 0) / eq.length;
    const esperado = 1 / (1 + 10 ** ((media(P) - media(B)) / 400));
    const { B: gB, P: gP } = placarDe(j), v = vencedorDe(j);
    const real = v === 'B' ? 1 : v === 'E' ? 0.5 : 0;
    const d = ELO.k * Math.max(1, Math.log2(Math.abs(gB - gP) + 1)) * (real - esperado);
    const mexer = (x, v) => { x.forma = Math.max(-ELO.limite, Math.min(ELO.limite, x.forma + v)); x.jogos++; x.ultimo = v; };
    B.forEach((x) => mexer(x, d)); P.forEach((x) => mexer(x, -d));
  }
  for (const x of Object.values(F)) x.elo = Math.round(base(x.id) + x.forma);
  return F;
}

// Cartas com o overall corrigido pela forma (para gerar equipas), no máximo ±maxPct; as áreas mudam na mesma proporção.
export function aplicarForma(cartas, elo) {
  const out = {};
  for (const [id, c] of Object.entries(cartas)) {
    const f = elo[id]?.forma || 0;
    if (c.overall == null || !f) { out[id] = c; continue; }
    // A forma também nas áreas (Rui, 17/11): a mesma percentagem do overall, para o gerador e o cartão equilibrarem as áreas
    // com a mesma força com que equilibram o overall (antes, o overall subia com a forma e as áreas ficavam iguais à carta).
    const overall = Math.round(c.overall + ajusteElo(c.overall, f)), k = c.overall ? overall / c.overall : 1;
    out[id] = { ...c, overall, stats: Object.fromEntries(Object.entries(c.stats || {}).map(([a, v]) => [a, v == null ? v : v * k])) };
  }
  return out;
}
