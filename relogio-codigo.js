// Jogo inteiro num texto curto: serve para guardar no relógio (os ficheiros lêem-se aos 4 KB) e para os códigos QR.
// Só usa letras, números e . ~ - (passam num endereço sem mudar). O site usa ESTE MESMO ficheiro para ler
// (docs/relogio-codigo.js é uma cópia feita por ferramentas/gera.mjs).
//
// 1.<fase><min><rondas><lado><enviado>.<gameId>.<data>.<inicio>.<fim>.<pausaTotal>.<pausadoEm>.<ids B>.<ids P>.<grFixo>.<baliza>
//  .<golos>.<penaltis>.<turnos>.<fit>
// Tempos de jogo em décimos de segundo, base 36, 4 casas. Jogadores pela posição (B seguidos dos P), 1 casa.

var VERSAO = '1';
var PARTES = { pd: 'd', pe: 'e', cab: 'c', out: 'o', pen: 'p' };
var RES = { golo: 'g', defendido: 'd', fora: 'f' };

function b36(n) { return Math.round(n).toString(36); }
function fixo(n, casas) {
  var s = b36(n > 0 ? n : 0);
  while (s.length < casas) s = '0' + s;
  return s;
}
function n36(s) { var n = parseInt(s, 36); return n === n ? n : 0; }
function chaveDe(o, v) { for (var k in o) if (o[k] === v) return k; return null; }

export function codificar(j, fit) {
  var ids = [], i, k, e, s, x;
  for (i = 0; i < j.brancos.length; i++) ids.push(j.brancos[i].id);
  for (i = 0; i < j.pretos.length; i++) ids.push(j.pretos[i].id);
  function q(id) { var n = id ? ids.indexOf(id) : -1; return n < 0 ? '-' : b36(n); }
  function lista(l) { var o = []; for (var a = 0; a < l.length; a++) o.push(l[a].id); return o.join('~'); }
  var lado = j.ladoInicio && j.ladoInicio.B ? (j.ladoInicio.B === 'oposto' ? 'o' : 'b') : '-';
  var out = [VERSAO, j.fase.charAt(0) + j.minTurno + j.rondas + lado + (j.enviado ? '1' : '0'), j.gameId, j.data.split('-').join(''),
    b36(j.inicioEpoch), b36(j.fimEpoch), b36(j.pausaTotal), b36(j.pausadoEm), lista(j.brancos), lista(j.pretos), q(j.grFixo && j.grFixo.B) + q(j.grFixo && j.grFixo.P)];
  s = '';
  for (k = 0; k < 2; k++) {
    e = k ? 'P' : 'B'; x = j.baliza[e];
    s += x ? q(x.atual) + fixo(x.inicio / 100, 4) + (x.expirou ? '1' : '0') + x.dur + (x.fixo ? '1' : '0') : '-';
  }
  out.push(s);
  s = '';
  for (i = 0; i < j.eventos.length; i++) {
    x = j.eventos[i];
    var pausa = x.epoch ? Math.round((x.epoch - j.inicioEpoch - x.t) / 1000) : 0;
    s += fixo(x.t / 100, 4) + fixo(pausa, 3) + (x.tipo === 'autogolo' ? x.equipa.toLowerCase() : x.equipa) + q(x.marcador) + q(x.assist) + q(x.gr) + (PARTES[x.parte] || '-');
  }
  out.push(s);
  s = '';
  for (i = 0; i < j.penaltis.length; i++) { x = j.penaltis[i]; s += fixo(x.t / 100, 4) + x.equipa + q(x.marcador) + q(x.gr) + RES[x.resultado]; }
  out.push(s);
  s = '';
  // Os turnos de cada equipa são seguidos: basta o fim de cada um.
  for (i = 0; i < j.turnos.length; i++) { x = j.turnos[i]; s += x.equipa + q(x.jogador) + fixo(x.ate / 100, 4); }
  out.push(s);
  out.push(fit ? codFit(fit) : '');
  return out.join('.');
}

// fit = { dono, hr: [média por minuto], passos: [passos por minuto], hrFim, hr60, calib: {pontos:[[cad,passada]]} }
function codFit(f) {
  var s = (f.dono || '') + '~' + fixo(f.hrFim || 0, 2) + fixo(f.hr60 || 0, 2) + '~', i, n = Math.max(f.hr.length, f.passos.length);
  for (i = 0; i < n; i++) s += fixo(f.hr[i] || 0, 2) + fixo(f.passos[i] || 0, 2);
  s += '~';
  var p = (f.calib && f.calib.pontos) || [];
  for (i = 0; i < p.length && i < 6; i++) s += fixo(p[i][0], 2) + fixo(p[i][1] * 100, 2);
  return s;
}

export function descodificar(txt, nomeDe) {
  var c = txt.split('.');
  if (c[0] !== VERSAO || c.length < 16) return null;
  function gente(s) {
    var o = [], v = s ? s.split('~') : [];
    for (var a = 0; a < v.length; a++) o.push({ id: v[a], nome: nomeDe(v[a]) });
    return o;
  }
  var cab = c[1], b = gente(c[8]), p = gente(c[9]), todos = b.concat(p), i, s, x, pos;
  function q(ch) { return ch === '-' || !todos[n36(ch)] ? null : todos[n36(ch)].id; }
  var ini = n36(c[4]);
  var j = {
    gameId: c[2], data: c[3] ? c[3].substring(0, 4) + '-' + c[3].substring(4, 6) + '-' + c[3].substring(6, 8) : '', brancos: b, pretos: p,
    minTurno: n36(cab.charAt(1)), rondas: n36(cab.charAt(2)), fase: cab.charAt(0) === 'j' ? 'jogo' : cab.charAt(0) === 'f' ? 'fim' : 'prep',
    inicioEpoch: ini, fimEpoch: n36(c[5]), pausadoEm: n36(c[7]), pausaTotal: n36(c[6]), eventos: [], penaltis: [], baliza: {}, turnos: [],
    enviado: cab.charAt(4) === '1', origem: 'huawei', ladoInicio: cab.charAt(3) === '-' ? null : { B: cab.charAt(3) === 'o' ? 'oposto' : 'balnearios' },
    grFixo: { B: q(c[10].charAt(0)), P: q(c[10].charAt(1)) }
  };
  s = c[11]; pos = 0;
  for (i = 0; i < 2; i++) {
    if (s.charAt(pos) === '-' || !s.charAt(pos)) { pos++; continue; }
    x = { atual: q(s.charAt(pos)), inicio: n36(s.substring(pos + 1, pos + 5)) * 100, expirou: s.charAt(pos + 5) === '1', dur: n36(s.charAt(pos + 6)) };
    if (s.charAt(pos + 7) === '1') x.fixo = true;
    j.baliza[i ? 'P' : 'B'] = x; pos += 8;
  }
  s = c[12];
  for (i = 0; i + 12 <= s.length; i += 12) {
    var t = n36(s.substring(i, i + 4)) * 100, k = s.charAt(i + 7), eq = k.toUpperCase();
    j.eventos.push({ t: t, tipo: k === eq ? 'golo' : 'autogolo', equipa: eq, marcador: q(s.charAt(i + 8)), assist: q(s.charAt(i + 9)),
      gr: q(s.charAt(i + 10)), parte: chaveDe(PARTES, s.charAt(i + 11)), epoch: ini + t + n36(s.substring(i + 4, i + 7)) * 1000 });
  }
  s = c[13];
  for (i = 0; i + 8 <= s.length; i += 8) {
    j.penaltis.push({ t: n36(s.substring(i, i + 4)) * 100, equipa: s.charAt(i + 4), marcador: q(s.charAt(i + 5)), gr: q(s.charAt(i + 6)), resultado: chaveDe(RES, s.charAt(i + 7)) });
  }
  s = c[14];
  var de = { B: 0, P: 0 };
  for (i = 0; i + 6 <= s.length; i += 6) {
    x = s.charAt(i); t = n36(s.substring(i + 2, i + 6)) * 100;
    j.turnos.push({ equipa: x, jogador: q(s.charAt(i + 1)), de: de[x], ate: t }); de[x] = t;
  }
  return { jogo: j, fit: c[15] ? descFit(c[15]) : null };
}
function descFit(s) {
  var v = s.split('~'), f = { dono: v[0], hrFim: n36(v[1].substring(0, 2)), hr60: n36(v[1].substring(2, 4)), hr: [], passos: [], calib: { pontos: [] } }, i;
  for (i = 0; i + 4 <= v[2].length; i += 4) { f.hr.push(n36(v[2].substring(i, i + 2))); f.passos.push(n36(v[2].substring(i + 2, i + 4))); }
  for (i = 0; i + 4 <= v[3].length; i += 4) f.calib.pontos.push([n36(v[3].substring(i, i + 2)), n36(v[3].substring(i + 2, i + 4)) / 100]);
  return f;
}

// ---------- partes para os códigos QR ----------
// Cada parte: <n.º><total><soma de 5 casas><bocado>. A soma é do jogo inteiro: junta só partes do mesmo jogo e apanha erros.
export function soma(s) {
  var a = 1, b = 0;
  for (var i = 0; i < s.length; i++) { a = (a + s.charCodeAt(i)) % 1291; b = (b + a) % 1291; }
  return fixo(b * 1291 + a, 5).substring(0, 5);
}
export function partir(txt, max) {
  var n = Math.ceil(txt.length / max), tam = Math.ceil(txt.length / n), z = soma(txt), out = [];
  for (var i = 0; i < n; i++) out.push(b36(i + 1) + b36(n) + z + txt.substring(i * tam, (i + 1) * tam));
  return out;
}
export function lerParte(s) {
  var n = n36(s.charAt(0)), de = n36(s.charAt(1));
  if (s.length < 8 || n < 1 || n > de) return null;
  return { n: n, de: de, soma: s.substring(2, 7), txt: s.substring(7) };
}
// partes: { n: texto }. Devolve o jogo em texto, ou null se falta alguma ou a soma não bate.
export function juntar(partes, de, z) {
  var s = '';
  for (var i = 1; i <= de; i++) { if (typeof partes[i] !== 'string') return null; s += partes[i]; }
  return soma(s) === z ? s : null;
}
