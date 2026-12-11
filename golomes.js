// 🏆 Golo do mês (Rui, 11/12): ⭐ favoritos (sem limite, coleção pessoal) e 3 votos por mês, 1 ponto cada, em golos diferentes
// e nunca num golo próprio. Fecha no dia 1 às 00:00 (hora de Portugal): ganha o mais votado; empate → mais ⭐; ainda empate → o
// mais recente. O resultado é calculado pela app do admin (sem servidor) e guardado em public/golosMes = { 'AAAA-MM': {...} },
// que todos leem: o prémio no Início (primeira semana) e o troféu no perfil do marcador.
// Id de cada golo: `${inicioEpoch}:${n}`, com o n de videos/{inicioEpoch}.golos[].

export const VOTOS_MES = 3;
const FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' });
// Mês (hora de Portugal) de um instante, como 'AAAA-MM'; e o dia do mês.
export function mesDe(ts) { const p = Object.fromEntries(FMT.formatToParts(ts).map((x) => [x.type, x.value])); return `${p.year}-${p.month}`; }
export const diaDoMes = (ts) => Number(Object.fromEntries(FMT.formatToParts(ts).map((x) => [x.type, x.value])).day);
export function mesAnterior(mes) { const [a, m] = mes.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; }
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
export const idGolo = (ini, n) => `${ini}:${n}`;

// Golos com vídeo de um mês: res = [{ id, jogo }] (jogos publicados); videos = { inicioEpoch: videos/{id} }.
export function golosDoMes(res, videos, mes) {
  const L = [];
  for (const r of res) {
    const j = r.jogo, ini = j.inicioEpoch, v = ini && videos[ini];
    if (!v?.youtube || mesDe(ini) !== mes) continue;
    (v.golos || []).forEach((g, k) => {
      const n = Number(g.n) || k + 1, e = (j.eventos || []).find((x) => x.t === Number(g.t));
      if (!e) return;
      L.push({ id: idGolo(ini, n), ini, n, jogoId: r.id, t: e.t, equipa: e.equipa, marcador: e.marcador, assist: e.assist || null, tipo: e.tipo,
        yt: v.youtube, a: Number(g.ini) || 0, b: Number(g.fim) || 0, ar: Number(v.ar) || 0 });
    });
  }
  return L.sort((x, y) => y.ini - x.ini || y.n - x.n);
}

// Vencedor: votos = [{ votante, mes, golos: [ids] }], favs = [{ votante, golos: [ids] }]. Ignora votos repetidos e golos próprios.
export function vencedor(golos, votos, favs) {
  const por = Object.fromEntries(golos.map((g) => [g.id, g]));
  const pts = {}, f = {};
  for (const v of votos || []) for (const id of [...new Set(v.golos || [])].slice(0, VOTOS_MES))
    if (por[id] && por[id].marcador !== v.votante) pts[id] = (pts[id] || 0) + 1;
  for (const x of favs || []) for (const id of new Set(x.golos || [])) if (por[id]) f[id] = (f[id] || 0) + 1;
  const ord = Object.keys(pts).sort((a, b) => pts[b] - pts[a] || (f[b] || 0) - (f[a] || 0) || por[b].ini - por[a].ini || por[b].n - por[a].n);
  if (!ord.length) return null;
  const g = por[ord[0]];
  return { id: g.id, jogoId: g.jogoId, marcador: g.marcador, assist: g.assist, equipa: g.equipa, yt: g.yt, a: g.a, b: g.b, ar: g.ar,
    votos: pts[g.id], favoritos: f[g.id] || 0, votantes: (votos || []).length };
}
