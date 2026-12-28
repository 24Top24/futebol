// Contas da página do relógio (relogio.html), sem ecrã nem base de dados, para se poderem testar.
import { codificar, descodificar, lerParte, juntar, soma } from './relogio-codigo.js';

export const eGenerico = (id) => /^[bp]\d$/.test(id);
const nomeGen = (id) => (id[0] === 'b' ? 'Branco ' : 'Preto ') + id[1];

// Guarda uma parte lida. guardadas = { soma: { de, ts, p: { n: texto } } }. Devolve a soma do jogo a que pertence, ou null.
export function receber(guardadas, texto, agora = Date.now()) {
  const p = lerParte(texto);
  if (!p || p.n > p.de) return null;
  const g = (guardadas[p.soma] ||= { de: p.de, ts: agora, p: {} });
  if (g.de !== p.de) return null;
  g.p[p.n] = p.txt; g.ts = agora;
  // Só ficam os 5 jogos lidos há menos tempo.
  for (const k of Object.keys(guardadas).sort((a, b) => guardadas[b].ts - guardadas[a].ts).slice(5)) delete guardadas[k];
  return p.soma;
}
export const faltam = (g) => Array.from({ length: g.de }, (_, i) => i + 1).filter((n) => g.p[n] == null);
export const completo = (g, z) => juntar(g.p, g.de, z);

// Texto de um código QR (endereço completo ou só o que vem depois do #) → a parte.
export const doQR = (t) => { const i = t.indexOf('relogio.html#'); return i >= 0 ? t.slice(i + 13) : null; };

export function abrirJogo(txt, nomes = {}) {
  const r = descodificar(txt, (id) => nomes[id] || (eGenerico(id) ? nomeGen(id) : '?'));
  return r && r.jogo.fase === 'fim' ? r : null;
}

// Endereço com o jogo inteiro, para mandar a quem o possa pôr no site: #J<soma><jogo>&<nomes que o site não conhece>
export function endereco(base, jogo, fit, conhecidos = {}) {
  const t = codificar(jogo, fit);
  const extra = [...jogo.brancos, ...jogo.pretos].filter((p) => !eGenerico(p.id) && conhecidos[p.id] !== p.nome).map((p) => `${p.id}:${encodeURIComponent(p.nome)}`);
  return `${base}#J${soma(t)}${t}${extra.length ? '&' + extra.join('&') : ''}`;
}
export function lerEndereco(h) {
  if (!h.startsWith('J')) return null;
  // O Garmin Connect pode acrescentar «?…» ao fim ou trocar o ~ por %7E.
  h = h.replace(/\?.*$/, '').replace(/%7E/gi, '~');
  const [corpo, ...ex] = h.slice(1).split('&'), z = corpo.slice(0, 5), txt = corpo.slice(5);
  if (soma(txt) !== z) return null;
  const nomes = {};
  for (const x of ex) { const i = x.indexOf(':'); if (i > 0) try { nomes[x.slice(0, i)] = decodeURIComponent(x.slice(i + 1)); } catch { /* nome estragado: fica «?» */ } }
  return { txt, nomes };
}

// Quem aparece no jogo e quantas vezes (para ajudar a dizer quem é «Branco 3»).
export function numeros(j, id) {
  const g = j.eventos.filter((e) => e.tipo === 'golo' && e.marcador === id).length, a = j.eventos.filter((e) => e.assist === id).length;
  const aparece = g || a || j.eventos.some((e) => e.marcador === id || e.gr === id) || j.penaltis.some((p) => p.marcador === id || p.gr === id) || j.turnos.some((t) => t.jogador === id);
  return { g, a, aparece: !!aparece };
}
// mapa: { id antigo: { id, nome } | null }. null = não jogou, sai da equipa. alvo = jogo marcado no site ou null.
export function corrigir(j, mapa, alvo) {
  const quem = (id) => (id ? (mapa[id] ? mapa[id].id : id) : id);
  const eq = (l) => l.filter((p) => mapa[p.id] !== null).map((p) => { const x = mapa[p.id] || p; return { id: x.id, nome: x.nome }; });
  const n = { ...j, brancos: eq(j.brancos), pretos: eq(j.pretos), enviado: true,
    eventos: j.eventos.map((e) => ({ ...e, marcador: quem(e.marcador), assist: quem(e.assist), gr: quem(e.gr) })),
    penaltis: j.penaltis.map((p) => ({ ...p, marcador: quem(p.marcador), gr: quem(p.gr) })),
    turnos: j.turnos.map((t) => ({ ...t, jogador: quem(t.jogador) })),
    baliza: Object.fromEntries(Object.entries(j.baliza).map(([e, b]) => [e, { ...b, atual: quem(b.atual) }])),
    grFixo: j.grFixo.B || j.grFixo.P ? { B: quem(j.grFixo.B), P: quem(j.grFixo.P) } : null };
  if (alvo) { n.gameId = alvo.id; if (alvo.data) n.data = alvo.data; if (!n.ladoInicio && alvo.ladoInicio?.B) n.ladoInicio = alvo.ladoInicio; if (!n.grFixo && alvo.grFixo) n.grFixo = alvo.grFixo; }
  return n;
}
// Nomes por dizer, repetidos ou jogador que saiu mas aparece no jogo.
export function problemas(j, mapa) {
  const todos = [...j.brancos, ...j.pretos], out = [];
  const falta = todos.filter((p) => eGenerico(p.id) && mapa[p.id] === undefined);
  if (falta.length) out.push(falta.length === 1 ? `Falta dizer quem é ${falta[0].nome}` : `Falta dizer quem são ${falta.length} jogadores`);
  const ids = todos.filter((p) => mapa[p.id] !== null).map((p) => (mapa[p.id] || p)).filter((p) => !eGenerico(p.id));
  const rep = ids.find((p, i) => ids.findIndex((q) => q.id === p.id) !== i);
  if (rep) out.push(`${rep.nome} está escolhido duas vezes`);
  return out;
}
// Jogo marcado no site que bate certo: o mesmo dia; se houver vários, o que tiver mais jogadores em comum.
export function jogoMarcado(j, games) {
  const ids = new Set([...j.brancos, ...j.pretos].map((p) => p.id));
  const comum = (g) => [...(g.brancos || []), ...(g.pretos || [])].filter((id) => ids.has(id)).length;
  return games.filter((g) => g.data === j.data).sort((a, b) => comum(b) - comum(a) || (b.criado || 0) - (a.criado || 0))[0] || null;
}
// Se as equipas do jogo marcado são estas, mas ao contrário (Brancos ↔ Pretos), ou outras: só se avisa.
export function equipasDiferentes(j, g) {
  if (!g) return false;
  const de = (l) => l.map((p) => p.id ?? p).filter((id) => !eGenerico(id)).sort().join();
  return de(j.brancos) !== de(g.brancos || []) || de(j.pretos) !== de(g.pretos || []);
}
// Dados do relógio → formato fit do site: a média de cada minuto e os passos repartidos em 12 bocados de 5 s.
export function fitDoSite(f, player) {
  if (!f || (!f.hr.some(Boolean) && !f.passos.some(Boolean))) return null;
  const bins = [];
  f.passos.forEach((n, m) => { for (let k = 0; k < 12; k++) bins.push([m * 60000 + k * 5000, Math.floor(((k + 1) * n) / 12) - Math.floor((k * n) / 12)]); });
  return { tipo: 'huawei', dono: player || f.dono || null, hr: f.hr.map((v, m) => [m * 60000 + 30000, v]).filter((x) => x[1]), bins, passosSensor: f.passos.reduce((s, n) => s + n, 0),
    calorias: 0, passos: 0, distancia: 0, hrFim: f.hrFim, hr60: f.hr60, fechado: true, ...(f.calib.pontos.length ? { calib: { pontos: f.calib.pontos } } : {}) };
}
