// 🔔 Avisos no telemóvel (Rui, 13/12/2026): notificações a pedir os votos (equipas e MVP).
// Android: Chrome, com a app instalada ou não. iPhone: iOS 16.4 ou mais recente e SÓ com a app no ecrã principal
// (Safari → Partilhar → Adicionar ao ecrã principal). A autorização só se pede num toque num botão (o iPhone obriga).
// O token deste telemóvel fica em avisos/{uid} da liga aberta = { token, player, slug, plat, ts }; quem envia é o Cloudflare
// Worker grátis (futebol-codigo/avisos-worker; o Firebase fica no plano Spark), quando se abre a votação das equipas ou acaba um jogo, e os lembretes a quem falta votar.
// Quem está em várias ligas fica registado em cada uma ao abri-la (avisos-on = '1' depois do primeiro «Ativar»).
import { DB } from './db.js?v=58';

const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const LS = 'avisos@';   // + liga ('fs' = a principal): 'token|player|slug|ts' do último registo (só se grava outra vez se mudar ou a cada 7 dias)
const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const chave = () => LS + (DB.ligaAtual() || 'fs');
const ligado = () => lsGet('avisos-on') === '1';

// 'ativo' | 'por-ativar' | 'negado' | 'ios-instalar' | 'ios-atualizar' | 'sem-suporte'
export function estadoAvisos() {
  if (DB.demo) return 'sem-suporte';
  if (ios() && !instalada()) return 'ios-instalar';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return ios() ? 'ios-atualizar' : 'sem-suporte';
  if (Notification.permission === 'denied') return 'negado';
  return Notification.permission === 'granted' && ligado() ? 'ativo' : 'por-ativar';
}

async function registar(player, slug) {
  const reg = await navigator.serviceWorker.ready;
  const token = await DB.tokenAvisos(reg);
  if (!token) throw new Error('Este browser não recebe avisos');
  const k = chave(), novo = `${token}|${player}|${slug}`, antes = lsGet(k) || '';
  if (antes.startsWith(novo + '|') && Date.now() - Number(antes.split('|')[3] || 0) < 7 * 864e5) return;
  await DB.guardarAviso({ token, player, slug, plat: ios() ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : 'outro' });
  lsSet(k, `${novo}|${Date.now()}`);
}

export async function ativarAvisos(player, slug) {
  if (await Notification.requestPermission() !== 'granted') return false;
  await registar(player, slug);
  lsSet('avisos-on', '1');
  DB.avisoTeste().catch(() => {});   // «Avisos ligados ✔» neste telemóvel: confirma que chega
  return true;
}

// Desliga neste telemóvel em todas as ligas onde se registou.
export async function desativarAvisos() {
  lsSet('avisos-on', '0');
  let ks = []; try { ks = Object.keys(localStorage).filter((k) => k.startsWith(LS)); } catch {}
  for (const k of ks) { const l = k.slice(LS.length); await DB.para(l === 'fs' ? null : l).apagarAviso(); try { localStorage.removeItem(k); } catch {} }
}

// Ao abrir a app: com os avisos ligados, confirma o token (o browser muda-o de vez em quando), o jogador e a liga.
export function refrescarAvisos(player, slug) {
  if (!player || estadoAvisos() !== 'ativo') return;
  registar(player, slug).catch((e) => console.error('Avisos', e));
}

const AJUDA = {
  'ios-instalar': 'No iPhone, os avisos só chegam com a app no ecrã principal: no Safari toca em <b>Partilhar</b> → <b>Adicionar ao ecrã principal</b> e abre a Futebolada a partir desse ícone.',
  'ios-atualizar': 'Este iPhone precisa do iOS 16.4 ou mais recente para receber avisos (Definições → Geral → Atualização de software).',
  negado: 'Os avisos estão bloqueados neste telemóvel. Liga-os nas definições do telemóvel → Notificações → Futebolada (no Chrome: ⋮ → Definições → Notificações).',
  'sem-suporte': 'Este browser não recebe avisos. No Android usa o Chrome; no iPhone, a app no ecrã principal.',
};

// Bloco das ⚙ Definições / os meus dados.
export function ligarBlocoAvisos(el, player, slug, toast) {
  if (!el) return;
  const e = estadoAvisos();
  el.innerHTML = `<b>🔔 Avisos no telemóvel</b>
    <div class="mute">${e === 'ativo' ? 'Ligados: recebes um aviso quando abre a votação das equipas, para votares no MVP e um lembrete se te esqueceres.'
      : e === 'por-ativar' ? 'Recebe um aviso quando abre a votação das equipas e para votares no MVP depois do jogo.' : AJUDA[e]}</div>
    ${e === 'ativo' ? '<button class="peq" id="av-off" style="margin-top:6px">Desligar os avisos</button>'
      : e === 'por-ativar' ? '<button class="peq prim" id="av-on" style="margin-top:6px">🔔 Ativar avisos</button>' : ''}`;
  el.querySelector('#av-on')?.addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try { toast((await ativarAvisos(player, slug)) ? 'Avisos ligados ✔' : 'Sem autorização — os avisos ficaram desligados'); }
    catch (err) { console.error(err); toast('Não deu para ligar os avisos: ' + (err.message || err)); }
    ligarBlocoAvisos(el, player, slug, toast);
  });
  el.querySelector('#av-off')?.addEventListener('click', async () => { await desativarAvisos(); toast('Avisos desligados'); ligarBlocoAvisos(el, player, slug, toast); });
}

// Cartão no Início do jogador: só enquanto não os ligou (ou no iPhone sem a app no ecrã principal). «Agora não» = 30 dias sem aparecer.
export function htmlAvisoInicio() {
  const e = estadoAvisos();
  if (!['por-ativar', 'ios-instalar'].includes(e) || Date.now() - Number(lsGet('avisos-dispensa') || 0) < 30 * 864e5) return '';
  return `<div class="aviso" id="av-inicio"><span class="ic">🔔</span><div><b>Avisos para votar</b><p>${e === 'por-ativar'
    ? 'Recebe no telemóvel um aviso quando abre a votação das equipas e para votares no MVP.' : AJUDA[e]}</p>
    <p><button class="peq" id="av-agora-nao">Agora não</button></p></div>${e === 'por-ativar' ? '<button class="peq prim" id="av-ativar">Ativar</button>' : ''}</div>`;
}
export function ligarAvisoInicio(raiz, player, slug, toast) {
  const box = raiz.querySelector('#av-inicio'); if (!box) return;
  box.querySelector('#av-agora-nao').onclick = () => { lsSet('avisos-dispensa', String(Date.now())); box.remove(); };
  box.querySelector('#av-ativar')?.addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try { if (await ativarAvisos(player, slug)) { toast('Avisos ligados ✔'); box.remove(); } else { toast('Sem autorização — os avisos ficaram desligados'); box.remove(); lsSet('avisos-dispensa', String(Date.now())); } }
    catch (err) { console.error(err); toast('Não deu para ligar os avisos: ' + (err.message || err)); ev.target.disabled = false; }
  });
}
