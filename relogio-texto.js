// Textos do jogo para a página do relógio.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COMO = { pd: 'pé direito', pe: 'pé esquerdo', cab: 'cabeça', pen: 'penálti' };
const RES = { defendido: 'defendido', fora: 'fora' };
// golosDe(j, 'B') = número; golosDe(j) = lista em HTML, com os penáltis falhados.
export function golosDe(j, e) {
  if (e) return (j.eventos || []).filter((x) => x.equipa === e).length;
  const nome = (id) => esc([...j.brancos, ...j.pretos].find((p) => p.id === id)?.nome || '?');
  const cor = (x) => (x.equipa === 'B' ? '⚪' : '⚫');
  return [...j.eventos.map((x) => [x.t, `${cor(x)} ${x.tipo === 'autogolo' ? 'Autogolo de ' : ''}${nome(x.marcador)}${x.assist ? ` (assist. ${nome(x.assist)})` : ''}${COMO[x.parte] ? ` · ${COMO[x.parte]}` : ''}`]),
    ...j.penaltis.filter((p) => RES[p.resultado]).map((p) => [p.t, `${cor(p)} Penálti de ${nome(p.marcador)}: ${RES[p.resultado]}`])]
    .sort((a, b) => a[0] - b[0]).map(([t, h]) => `<div>${Math.floor(t / 60000) + 1}' ${h}</div>`).join('') || '<div>Sem golos</div>';
}
export const minutoDe = (j) => { const s = Math.round((j.fimEpoch - j.inicioEpoch - j.pausaTotal) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
