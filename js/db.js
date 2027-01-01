"use strict";
// =====================================================================
// FANG // CAMADA DE DADOS
// Dois modos com a mesma interface (DB.list / get / put / patch / del / on):
//  - NUVEM: Firebase (Firestore + login por conta). É o modo do site publicado e dos apps.
//  - LOCAL: tudo no aparelho (localStorage) e aviso entre abas (BroadcastChannel).
//    Usado na prévia do Claude (que não alcança o Firebase), dentro de iframe, sem configuração ou com ?demo no endereço.
// As telas leem do cache de forma síncrona; na nuvem o cache é mantido pelos listeners do Firestore.
// =====================================================================
const dentroDeMoldura = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();   // prévia do Claude roda num iframe
const NUVEM = !!(window.FANG_FB && window.firebase && firebase.firestore)
  && !dentroDeMoldura && !/claude|anthropic/i.test(location.hostname)
  && !/[?&]demo\b/.test(location.search);

const DB = NUVEM ? (() => {
  // ---------------- modo NUVEM ----------------
  firebase.initializeApp(window.FANG_FB);
  const fs = firebase.firestore();
  try { fs.settings({ ignoreUndefinedProperties: true }); } catch (e) {}
  const ouvintes = {};        // col -> Set(cb)
  const fontes = {};          // col -> { fonte: { id: obj } }   (uma coleção pode vir de várias consultas)
  const otim = {};            // col -> { id: { obj | null, ate } } escrita otimista, até o Firestore confirmar
  const prontos = new Set(), esperas = [];
  let subs = [], subsMsgs = {}, subUsers = null;

  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const avisa = col => (ouvintes[col] || []).forEach(cb => { try { cb(); } catch (e) { console.error(e); } });
  function mapa(col) {
    const m = {}; Object.values(fontes[col] || {}).forEach(f => Object.assign(m, f));
    const o = otim[col] || {}, agora = Date.now();
    Object.entries(o).forEach(([id, x]) => {
      if (x.ate < agora) { delete o[id]; return; }
      if (x.obj === null) delete m[id]; else if (!m[id]) m[id] = x.obj; else Object.assign(m[id], x.obj);
    });
    return m;
  }
  const marcaOtim = (col, id, obj) => { (otim[col] = otim[col] || {})[id] = { obj, ate: Date.now() + 4000 }; };
  function erro(e) {
    console.error(e);
    if (window.UI) UI.toast(e && e.code === "permission-denied" ? "SEM PERMISSÃO PARA ISSO" : "FALHA DE CONEXÃO // TENTE DE NOVO", true);
  }
  function pronto(col) {
    if (prontos.has(col)) return; prontos.add(col);
    for (let i = esperas.length - 1; i >= 0; i--) if (esperas[i].cols.every(c => prontos.has(c))) { const w = esperas.splice(i, 1)[0]; try { w.cb(); } catch (e) { console.error(e); } }
  }
  // assina uma consulta e guarda o resultado como uma "fonte" da coleção
  function assina(col, fonte, consulta, aoMudar) {
    return consulta.onSnapshot(snap => {
      const m = {}; snap.forEach(d => { m[d.id] = Object.assign(d.data(), { id: d.id }); });
      (fontes[col] = fontes[col] || {})[fonte] = m;
      pronto(col); avisa(col); if (aoMudar) aoMudar();
    }, e => { console.error(col, fonte, e); (fontes[col] = fontes[col] || {})[fonte] = {}; pronto(col); avisa(col); });
  }
  // mensagens ficam em convs/{id}/msgs: uma assinatura por conversa visível (últimas 300)
  function sincMsgs() {
    const vis = new Set(Object.keys(mapa("convs")));
    Object.keys(subsMsgs).forEach(c => { if (!vis.has(c)) { subsMsgs[c](); delete subsMsgs[c]; if (fontes.msgs) delete fontes.msgs["c_" + c]; } });
    vis.forEach(c => { if (!subsMsgs[c]) subsMsgs[c] = assina("msgs", "c_" + c, fs.collection("convs").doc(c).collection("msgs").orderBy("ts").limitToLast(300)); });
    if (!vis.size) pronto("msgs");
  }
  const ref = (col, obj) => col === "msgs" ? fs.collection("convs").doc(obj.conv).collection("msgs").doc(obj.id) : fs.collection(col).doc(obj.id);
  const limpa = obj => { const o = { ...obj }; delete o.id; return o; };

  return {
    nuvem: true, novoId,
    list: col => Object.values(mapa(col)),
    get: (col, id) => (id == null ? null : mapa(col)[id] || null),
    put(col, obj) {
      if (!obj.id) obj.id = novoId();
      marcaOtim(col, obj.id, { ...obj }); avisa(col);
      ref(col, obj).set(limpa(obj)).catch(erro);
      return obj;
    },
    patch(col, id, parte) {
      const atual = mapa(col)[id]; if (!atual) return null;
      const novo = Object.assign({}, atual, parte);
      marcaOtim(col, id, novo); avisa(col);
      ref(col, novo).update(limpa(parte)).catch(erro);
      return novo;
    },
    del(col, id) {
      const atual = mapa(col)[id]; if (!atual) return;
      marcaOtim(col, id, null); avisa(col);
      ref(col, atual).delete().catch(erro);
    },
    on(col, cb) { (ouvintes[col] = ouvintes[col] || new Set()).add(cb); return () => ouvintes[col].delete(cb); },
    zera() {},
    // espera coleções chegarem pela primeira vez
    pronto: (...cols) => cols.every(c => prontos.has(c)),
    quando(cols, cb) { if (cols.every(c => prontos.has(c))) cb(); else esperas.push({ cols, cb }); },
    // fichas da tela de entrada: os perfis são públicos
    publico() { if (!subUsers) subUsers = assina("users", "todos", fs.collection("users")); },
    // depois do login: assina o que este operador pode ler
    assinaTudo(uid, mestre) {
      this.desassina();
      const s = (col, consulta, f, cb) => subs.push(assina(col, f || "q", consulta, cb));
      if (mestre) s("convs", fs.collection("convs"), "todas", sincMsgs);
      else {
        s("convs", fs.collection("convs").where("membros", "array-contains", uid), "minhas", sincMsgs);
        s("convs", fs.collection("convs").where("membros", "array-contains", "*"), "todos", sincMsgs);
      }
      ["npcs", "membros", "polos", "mapa", "regioes", "lidos", "estado"].forEach(c => s(c, fs.collection(c)));
      s("hex", mestre ? fs.collection("hex") : fs.collection("hex").where("sec", "==", false));
      s("figurinhas", fs.collection("figurinhas").where("dono", "==", uid));   // cada um só recebe as próprias
    },
    desassina() {
      subs.forEach(u => u()); subs = [];
      Object.values(subsMsgs).forEach(u => u()); subsMsgs = {};
      Object.keys(fontes).forEach(c => { if (c !== "users") delete fontes[c]; });
      Object.keys(otim).forEach(c => { if (c !== "users") delete otim[c]; });
      [...prontos].forEach(c => { if (c !== "users") prontos.delete(c); });
    },
  };
})() : (() => {
  // ---------------- modo LOCAL ----------------
  const PFX = "fang_db_";
  const canal = "BroadcastChannel" in window ? new BroadcastChannel("fang") : null;
  const ouvintes = {};   // col -> Set(cb)
  const cache = {};

  const ler = col => {
    if (cache[col]) return cache[col];
    try { cache[col] = JSON.parse(localStorage.getItem(PFX + col) || "{}") || {}; } catch (e) { cache[col] = {}; }
    return cache[col];
  };
  let avisouCheio = false;
  const grava = col => {
    try { localStorage.setItem(PFX + col, JSON.stringify(cache[col] || {})); avisouCheio = false; }
    catch (e) { if (!avisouCheio && window.UI) { avisouCheio = true; UI.toast("ARMAZENAMENTO CHEIO // APAGUE IMAGENS ANTIGAS", true); } }
  };
  const avisa = (col, local) => {
    (ouvintes[col] || []).forEach(cb => { try { cb(); } catch (e) { console.error(e); } });
    if (local && canal) canal.postMessage({ col });
  };
  if (canal) canal.onmessage = ev => { const col = ev.data && ev.data.col; if (!col) return; delete cache[col]; avisa(col, false); };
  window.addEventListener("storage", ev => { if (ev.key && ev.key.startsWith(PFX)) { const col = ev.key.slice(PFX.length); delete cache[col]; avisa(col, false); } });

  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  return {
    nuvem: false, novoId,
    list: col => Object.values(ler(col)),
    get: (col, id) => ler(col)[id] || null,
    put(col, obj) { const m = ler(col); if (!obj.id) obj.id = novoId(); m[obj.id] = obj; grava(col); avisa(col, true); return obj; },
    patch(col, id, parte) { const m = ler(col); if (!m[id]) return null; Object.assign(m[id], parte); grava(col); avisa(col, true); return m[id]; },
    del(col, id) { const m = ler(col); delete m[id]; grava(col); avisa(col, true); },
    on(col, cb) { (ouvintes[col] = ouvintes[col] || new Set()).add(cb); return () => ouvintes[col].delete(cb); },
    // apaga tudo (botão de reset da demonstração)
    zera() { Object.keys(localStorage).filter(k => k.startsWith(PFX)).forEach(k => localStorage.removeItem(k)); Object.keys(cache).forEach(k => delete cache[k]); },
    pronto: () => true,
    quando(cols, cb) { cb(); },
    publico() {}, assinaTudo() {}, desassina() {},
  };
})();
window.DB = DB;

// ---------------- contas (só na nuvem) ----------------
// Cada operador tem uma conta com e-mail interno (login@fang141.app) e a senha que ele escolhe.
// O mestre é a conta mestre@fang141.app, criada no console do Firebase e marcada em /mestres/{uid}.
const AUTH = NUVEM ? (() => {
  const a = firebase.auth(), DOM = "@fang141.app";
  const msgErro = e => ({
    "auth/wrong-password": "SENHA INCORRETA", "auth/invalid-credential": "SENHA INCORRETA", "auth/invalid-login-credentials": "SENHA INCORRETA",
    "auth/user-not-found": "CONTA NÃO ENCONTRADA", "auth/too-many-requests": "MUITAS TENTATIVAS // ESPERE UM POUCO",
    "auth/weak-password": "SENHA FRACA // USE 6 OU MAIS CARACTERES", "auth/network-request-failed": "SEM CONEXÃO",
  })[e && e.code] || "NÃO FOI POSSÍVEL ENTRAR";
  return {
    uid: () => (a.currentUser ? a.currentUser.uid : null),
    login: () => (a.currentUser && a.currentUser.email ? a.currentUser.email.replace(DOM, "") : null),
    muda: cb => a.onAuthStateChanged(cb),
    async entra(login, senha) { await a.signInWithEmailAndPassword(login + DOM, senha); },
    async cria(senha) { const login = "op-" + DB.novoId(); const r = await a.createUserWithEmailAndPassword(login + DOM, senha); return { uid: r.user.uid, login }; },
    sai: () => a.signOut(),
    msgErro,
  };
})() : null;
window.AUTH = AUTH;
