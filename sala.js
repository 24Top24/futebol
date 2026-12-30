// Jogo ao vivo em vários aparelhos («sala»). A MESMA lógica corre no site (docs/sala.js é uma cópia), no Amazfit e, em Kotlin, no Wear OS (Sala.kt).
// Só ES5 e sem expressões regulares, como o resto do comum/.
//
// O jogo é uma coleção de itens pequenos, cada um com a versão (v = hora em ms) e quem o mudou (d = aparelho). Junta-se item a item e
// ganha o mais recente, por isso a ordem em que as coisas chegam não interessa e ninguém grava por cima do jogo inteiro.
//   g_<aparelho>_<n> golo · p_<aparelho>_<n> penálti · k_<equipa>_<de> turno de GR acabado · b_<equipa> quem está na baliza
//   r relógio do jogo (fase, início, pausas) · c opções · q equipas · n_<aparelho> quem está ligado
// x = conteúdo; null = apagado. Um apagado fica guardado, para não voltar quando chegar um aparelho atrasado.
export var JANELA = 30000;            // golos da mesma equipa, marcados em aparelhos diferentes, com menos do que isto entre eles: é o mesmo golo

export function maisNovo(a, b) { return !b || a.v > b.v || (a.v === b.v && a.d > b.d); }
function n0(x) { return x === undefined || x === null || x === '' ? null : x; }
function igual(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function comeca(k, p) { return k.substring(0, 2) === p; }

// ---------- conteúdo de cada item, sempre com os campos pela mesma ordem ----------
function xGolo(e, so) {
  var o = { t: e.t, tipo: e.tipo, equipa: e.equipa, marcador: e.marcador, assist: n0(e.assist), gr: n0(e.gr), parte: n0(e.parte), epoch: e.epoch || 0 };
  if (so) o.so = 1;                   // «é outro golo»: nunca se junta
  return o;
}
function xPen(p, so) {
  var o = { t: p.t, equipa: p.equipa, marcador: p.marcador, gr: n0(p.gr), resultado: p.resultado };
  if (so) o.so = 1;
  return o;
}
function xTurno(t) { return { jogador: t.jogador, ate: t.ate }; }
function xBaliza(b) { return { atual: b.atual, inicio: b.inicio, dur: b.dur, fixo: !!b.fixo }; }
function xRelogio(j) { return { fase: j.fase, inicioEpoch: j.inicioEpoch, fimEpoch: j.fimEpoch, pausadoEm: j.pausadoEm, pausaTotal: j.pausaTotal }; }
function xOpcoes(j) {
  var l = j.ladoInicio && j.ladoInicio.B ? j.ladoInicio.B : null, g = j.grFixo || {};
  return { minTurno: j.minTurno, rondas: j.rondas, lado: l, grB: n0(g.B), grP: n0(g.P) };
}
function gente(l) { var o = [], i; for (i = 0; i < l.length; i++) o.push({ id: l[i].id, nome: l[i].nome }); return o; }
function xEquipas(j) { return { gameId: j.gameId || '', data: j.data || '', brancos: gente(j.brancos), pretos: gente(j.pretos) }; }

// ---------- juntar golos iguais ----------
function aparelhoDe(k) { return k.substring(2, k.lastIndexOf('_')); }
// Devolve [{ x, ids, duvida }] por ordem de tempo. Fica o que foi marcado primeiro; os outros só completam o que lhe falta.
function juntar(itens, p) {
  var l = [], out = [], k, i, m, a, g, u, ha;
  for (k in itens) if (comeca(k, p) && itens[k].x) l.push({ k: k, x: itens[k].x, ap: aparelhoDe(k) });
  l.sort(function (a1, b1) { return a1.x.t - b1.x.t || (a1.k < b1.k ? -1 : a1.k > b1.k ? 1 : 0); });
  for (i = 0; i < l.length; i++) {
    a = l[i]; g = null;
    for (m = out.length - 1; m >= 0 && !g && !a.x.so; m--) {
      u = out[m];
      if (u.x.equipa !== a.x.equipa) continue;
      if (a.x.t - u.x.t > JANELA) break;
      ha = u.so || u.aps.indexOf(a.ap) >= 0;
      if (!ha) g = u;
    }
    if (!g) { out.push({ x: a.x, ids: [a.k], aps: [a.ap], so: !!a.x.so, duvida: false }); continue; }
    g.ids.push(a.k); g.aps.push(a.ap);
    u = {}; for (k in g.x) u[k] = g.x[k];
    if (p === 'g_') {
      if (u.marcador === a.x.marcador && u.tipo === a.x.tipo) { if (!u.assist) u.assist = a.x.assist; if (!u.parte) u.parte = a.x.parte; }
      else g.duvida = true;
    } else if (u.marcador !== a.x.marcador || u.resultado !== a.x.resultado) g.duvida = true;
    g.x = u;
  }
  return out;
}

// ---------- itens → jogo ----------
// Põe no jogo o que está na sala. O que é só deste aparelho (expirou, enviado…) fica como estava.
export function montar(j, itens) {
  var l, i, k, x, e, a, q = itens.q && itens.q.x, c = itens.c && itens.c.x, r = itens.r && itens.r.x;
  if (q) { j.gameId = q.gameId; j.data = q.data; j.brancos = gente(q.brancos); j.pretos = gente(q.pretos); }
  if (c) { j.minTurno = c.minTurno; j.rondas = c.rondas; j.ladoInicio = c.lado ? { B: c.lado } : null; j.grFixo = { B: c.grB, P: c.grP }; }
  if (r) { j.fase = r.fase; j.inicioEpoch = r.inicioEpoch; j.fimEpoch = r.fimEpoch; j.pausadoEm = r.pausadoEm; j.pausaTotal = r.pausaTotal; }
  l = juntar(itens, 'g_'); j.eventos = [];
  for (i = 0; i < l.length; i++) { x = xGolo(l[i].x); x.gids = l[i].ids; if (l[i].duvida) x.duvida = true; j.eventos.push(x); }
  l = juntar(itens, 'p_'); j.penaltis = [];
  for (i = 0; i < l.length; i++) { x = xPen(l[i].x); x.gids = l[i].ids; j.penaltis.push(x); }
  j.turnos = [];
  for (k in itens) if (comeca(k, 'k_') && itens[k].x) {
    x = itens[k].x; a = parseInt(k.substring(4), 10);
    if (x.ate > a) j.turnos.push({ equipa: k.charAt(2), jogador: x.jogador, de: a, ate: x.ate });
  }
  j.turnos.sort(function (a1, b1) { return a1.de - b1.de || (a1.equipa < b1.equipa ? -1 : 1); });
  for (i = 0; i < 2; i++) {
    e = i ? 'P' : 'B'; x = itens['b_' + e] && itens['b_' + e].x; a = j.baliza[e];
    if (!x) continue;
    if (a && igual(xBaliza(a), xBaliza(x))) continue;
    j.baliza[e] = { atual: x.atual, inicio: x.inicio, expirou: !!(a && a.expirou && a.atual === x.atual && a.inicio === x.inicio), dur: x.dur };
    if (x.fixo) j.baliza[e].fixo = true;
  }
  return j;
}

// ---------- jogo → itens ----------
// Compara o jogo com o que a sala diz e escreve só o que mudou aqui. s = { ap, n, itens }. Devolve quantos itens mudaram.
export function apanhar(s, j, agora) {
  var it = s.itens, mudou = 0, v = agora, k, i, base;
  for (k in it) if (it[k].v >= v) v = it[k].v + 1;       // acima de tudo o que já se viu: um relógio atrasado não perde as correções
  function por(ch, x) { it[ch] = { v: v, d: s.ap, x: x }; mudou++; }
  function unico(ch, x) { if (!it[ch] || !igual(it[ch].x, x)) por(ch, x); }
  function lista(p, l, fx) {
    var antes = juntar(it, p), vistos = {}, a, m, n, x;
    for (a = 0; a < l.length; a++) {
      if (!l[a].gids) { s.n++; l[a].gids = [p + s.ap + '_' + s.n]; por(l[a].gids[0], fx(l[a])); vistos[l[a].gids[0]] = 1; continue; }
      for (m = 0; m < l[a].gids.length; m++) vistos[l[a].gids[m]] = 1;
      for (n = 0; n < antes.length; n++) {
        if (antes[n].ids[0] !== l[a].gids[0]) continue;
        x = fx(l[a], antes[n].so);
        if (!igual(x, fx(antes[n].x, antes[n].so)) || (l[a].certo && antes[n].duvida)) {
          por(antes[n].ids[0], x);                       // corrigido: fica um só, sem dúvidas
          for (m = 1; m < antes[n].ids.length; m++) por(antes[n].ids[m], null);
          l[a].gids = [antes[n].ids[0]]; delete l[a].duvida;
        }
        delete l[a].certo;
      }
    }
    for (n = 0; n < antes.length; n++) if (!vistos[antes[n].ids[0]]) for (m = 0; m < antes[n].ids.length; m++) por(antes[n].ids[m], null);
  }
  lista('g_', j.eventos, xGolo); lista('p_', j.penaltis || [], xPen);
  for (i = 0; i < j.turnos.length; i++) unico('k_' + j.turnos[i].equipa + '_' + j.turnos[i].de, xTurno(j.turnos[i]));
  for (i = 0; i < 2; i++) { base = i ? 'P' : 'B'; if (j.baliza[base]) unico('b_' + base, xBaliza(j.baliza[base])); }
  unico('r', xRelogio(j)); unico('c', xOpcoes(j)); unico('q', xEquipas(j));
  return mudou;
}
// «É outro golo»: separa os que a app juntou.
export function separar(s, ev, agora) {
  var v = agora, k, i, it = s.itens, x, c;
  for (k in it) if (it[k].v >= v) v = it[k].v + 1;
  for (i = 0; i < ev.gids.length; i++) {
    if (!it[ev.gids[i]] || !it[ev.gids[i]].x) continue;
    x = {}; for (c in it[ev.gids[i]].x) x[c] = it[ev.gids[i]].x[c];
    x.so = 1; it[ev.gids[i]] = { v: v, d: s.ap, x: x };
  }
}
export function apresentar(s, nome, agora) { s.itens['n_' + s.ap] = { v: agora, d: s.ap, x: { nome: nome } }; }
// «m» diz se é experiência. A sério, só começa e acaba no relógio Android, que é quem manda o jogo para os resultados.
export function experiencia(itens) { var m = itens.m && itens.m.x; return !m || m.teste !== false; }
export function ligados(itens) { var l = [], k; for (k in itens) if (comeca(k, 'n_') && itens[k].x) l.push(itens[k].x.nome); return l; }
// Quem marcou o golo pela primeira vez.
export function quemMarcou(itens, ev) { var i = ev.gids && itens['n_' + aparelhoDe(ev.gids[0])]; return i && i.x ? i.x.nome : ''; }

// ---------- juntar com o que vem da rede ----------
// Devolve quantos itens mudaram aqui.
export function receber(itens, novos) {
  var n = 0, k;
  for (k in novos) if (maisNovo(novos[k], itens[k])) { itens[k] = novos[k]; n++; }
  return n;
}
export function porEnviar(itens, la) { var o = {}, k; for (k in itens) if (maisNovo(itens[k], la[k])) o[k] = itens[k]; return o; }
export function vazio(o) { for (var k in o) return false; return true; }

// ---------- Firestore por REST ----------
// salas/{código} = { criado, expira, i: { <item>: '{"v":…,"d":…,"x":…}' } }
function boa(k) {                      // só chaves nossas, para poderem ir no endereço sem aspas
  for (var i = 0; i < k.length; i++) if ('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'.indexOf(k.charAt(i)) < 0) return false;
  return k.length > 0 && k.length < 60;
}
export function lerDoc(doc) {
  var o = {}, f = doc.fields && doc.fields.i && doc.fields.i.mapValue && doc.fields.i.mapValue.fields, k, x;
  for (k in f || {}) {
    if (!boa(k)) continue;
    try { x = JSON.parse(f[k].stringValue); } catch (e) { x = null; }
    if (x && typeof x.v === 'number' && typeof x.d === 'string') o[k] = { v: x.v, d: x.d, x: x.x === undefined ? null : x.x };
  }
  return o;
}
// Cada item é um campo à parte: dois aparelhos a gravar coisas diferentes nunca se atropelam. Se for o mesmo item e ficar o mais antigo, quem
// tem o mais recente volta a mandá-lo na volta seguinte (porEnviar). Não se usa currentDocument.updateTime: com ele as regras avaliam «create».
export function pedidoGravar(base, chave, codigo, itens) {
  var m = '', f = {}, k;
  for (k in itens) { m += '&updateMask.fieldPaths=i.' + k; f[k] = { stringValue: JSON.stringify(itens[k]) }; }
  return { url: base + 'salas/' + codigo + '?key=' + chave + '&currentDocument.exists=true' + m, metodo: 'PATCH', corpo: JSON.stringify({ fields: { i: { mapValue: { fields: f } } } }) };
}
// Uma volta: lê a sala, manda o que aqui é mais recente e devolve cb({ itens, versao }) ou cb({ erro }).
// pedir(metodo, url, corpo, cb(estado, objeto)); estado 0 = sem rede.
export function volta(pedir, base, chave, codigo, itens, cb) {
  pedir('GET', base + 'salas/' + codigo + '?key=' + chave, null, function (st, doc) {
    if (st !== 200) { cb({ erro: st === 404 ? 'codigo' : st === 403 ? 'acabou' : 'rede' }); return; }
    var la = lerDoc(doc), manda = porEnviar(itens, la), p;
    if (vazio(manda)) { cb({ itens: la, versao: doc.updateTime }); return; }
    p = pedidoGravar(base, chave, codigo, manda);
    pedir(p.metodo, p.url, p.corpo, function (s2, d2) {
      if (s2 === 200) cb({ itens: lerDoc(d2), versao: d2.updateTime });
      else cb({ erro: s2 === 403 ? 'acabou' : 'rede', itens: la, versao: doc.updateTime });
    });
  });
}
