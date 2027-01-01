"use strict";
// =====================================================================
// FANG // INSTABILIDADE
// O mestre liga uma pane no aparelho: a tela inteira dos jogadores vira ruído com o aviso
// "SINAL PERDIDO" e o app fica travado até o mestre desligar.
// estado/fang: { instavel: bool, msg: "", desde }
// =====================================================================
const INST = (() => {
  const estado = () => DB.get("estado", "fang") || { instavel: false, msg: "" };
  const mestre = () => { const u = APP.eu(); return !!u && u.papel === "mestre"; };
  const dentro = () => document.body.classList.contains("dentro");
  let el = null, rodando = false, previa = false, estavaAtiva = false, raf = 0;

  // ---------- tela de sinal perdido ----------
  function monta() {
    if (el) return el;
    el = document.createElement("div");
    el.className = "inst"; el.hidden = true; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-label", "Sinal perdido");
    el.innerHTML = `
      <canvas class="inst-ruido" width="160" height="100"></canvas>
      <div class="inst-faixas" aria-hidden="true"></div>
      <div class="inst-rasgo" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="inst-cantos" aria-hidden="true"><span>FANG // S/N 0141</span><span>ERR 0x141</span><span>FREQ ---.- MHz</span><span id="instHora">--:--:--</span></div>
      <div class="inst-p">
        <svg class="inst-ant" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 30v26M24 56h16M22 20a14 14 0 0 1 20 0M16 14a22 22 0 0 1 32 0M27 25a7 7 0 0 1 10 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"/><path d="M10 54L54 10" stroke="#f2a93b" stroke-width="4"/></svg>
        <small class="inst-jp">SIGNAL LOST</small>
        <b class="inst-t" data-t="SINAL PERDIDO">SINAL PERDIDO</b>
        <p class="inst-s">LINK COM A REDE <span class="inst-cens">■■■</span> INTERROMPIDO</p>
        <p class="inst-msg" id="instMsg" hidden></p>
        <p class="inst-bar"><span>RESTABELECENDO</span><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></p>
        <p class="inst-prev" hidden>PRÉVIA DO MESTRE // TOQUE PARA FECHAR</p>
      </div>`;
    document.body.appendChild(el);
    // trava: nada atravessa a tela (toque, clique, rolagem); só a prévia do mestre fecha
    ["pointerdown", "click", "touchstart", "wheel", "contextmenu"].forEach(ev => el.addEventListener(ev, e => {
      e.stopPropagation(); if (ev !== "touchstart") e.preventDefault();
      if (previa && ev === "click") fechaPrevia();
    }, { passive: false }));
    return el;
  }
  // ruído: estática em baixa resolução, esticada na tela (barato)
  function ruido() {
    const cv = el.querySelector("canvas"), x = cv.getContext("2d"), img = x.createImageData(cv.width, cv.height), d = img.data;
    let ult = 0;
    const passo = t => {
      if (!rodando) return;
      raf = requestAnimationFrame(passo);
      if (t - ult < 45) return; ult = t;
      for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255 | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      x.putImageData(img, 0, 0);
      const h = el.querySelector("#instHora"); if (h) h.textContent = new Date().toTimeString().slice(0, 8).replace(/\d/g, c => Math.random() < .18 ? "#" : c);   // relógio falhando
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { rodando = true; passo(1000); rodando = false; return; }
    raf = requestAnimationFrame(passo);
  }
  function mostra(comoPrevia) {
    monta(); previa = !!comoPrevia;
    const s = estado(), m = el.querySelector("#instMsg");
    m.hidden = !s.msg; m.textContent = s.msg || "";
    el.querySelector(".inst-prev").hidden = !previa;
    el.hidden = false;
    const app = document.getElementById("app"); if (app && !previa) app.inert = true;
    if (!rodando) { rodando = true; ruido(); }
  }
  function esconde() {
    if (!el) return; el.hidden = true; rodando = false; cancelAnimationFrame(raf); previa = false;
    const app = document.getElementById("app"); if (app) app.inert = false;
  }
  function fechaPrevia() { esconde(); }
  // teclado também travado enquanto a pane estiver na tela (fora a prévia)
  document.addEventListener("keydown", e => {
    if (!el || el.hidden) return;
    if (previa) { if (e.key === "Escape") fechaPrevia(); return; }
    e.preventDefault(); e.stopPropagation();
  }, true);

  // ---------- estado ----------
  function aplica() {
    const s = estado(), ativa = !!s.instavel && dentro();
    document.body.classList.toggle("inst-on", ativa);
    if (ativa && !mestre()) {
      if (!estavaAtiva && window.CFG) CFG.toca("estatica");
      if (!el || el.hidden || previa) mostra(false);
    } else if (!previa) esconde();
    estavaAtiva = ativa;
    // aviso no topo para o mestre (tocar abre a prévia)
    const topo = document.querySelector(".topo"); if (!topo) return;
    let tag = topo.querySelector(".inst-tag");
    if (ativa && mestre()) {
      if (!tag) { tag = document.createElement("button"); tag.className = "inst-tag"; tag.dataset.instPrev = ""; tag.textContent = "INSTÁVEL"; tag.title = "Ver como os jogadores estão vendo"; topo.querySelector(".topo-u").before(tag); }
    } else if (tag) tag.remove();
  }
  DB.on("estado", aplica);
  DB.on("users", () => setTimeout(aplica, 0));

  // ---------- controle do mestre (Perfil) ----------
  function painel() {
    const s = estado();
    return `<h3>INSTABILIDADE ${s.instavel ? '<em class="bd-i">ATIVA</em>' : ""}</h3>
      <p class="nota">Derruba o sinal do FANG de todos os jogadores: a tela vira ruído com o aviso SINAL PERDIDO e nada funciona até você desligar.</p>
      <label class="f"><span>Mensagem na tela (opcional)</span><input class="in" id="instMsgIn" maxlength="120" value="${E(s.msg || "")}" placeholder="ex.: INTERFERÊNCIA ELETROMAGNÉTICA DETECTADA"></label>
      <div class="menu"><button class="btn ${s.instavel ? "" : "danger"}" data-inst-liga>${s.instavel ? "RESTABELECER O SINAL" : "LIGAR INSTABILIDADE"}</button><button class="btn" data-inst-prev>VER PRÉVIA</button></div>`;
  }
  document.addEventListener("click", async e => {
    if (e.target.closest("[data-inst-prev]")) { mostra(true); if (window.CFG) CFG.toca("estatica"); return; }
    if (!e.target.closest("[data-inst-liga]") || !mestre()) return;
    const s = estado(), msg = (document.getElementById("instMsgIn") || {}).value || "";
    if (!s.instavel && !(await UI.pergunta("Derrubar o sinal do FANG de todos os jogadores agora? Eles ficam travados até você restabelecer.", "LIGAR"))) return;
    DB.put("estado", { id: "fang", instavel: !s.instavel, msg: msg.trim().slice(0, 120), desde: Date.now() });
    UI.toast(s.instavel ? "SINAL RESTABELECIDO" : "INSTABILIDADE LIGADA");
  });
  // a mensagem pode ser trocada com a pane ligada
  document.addEventListener("change", e => {
    if (e.target.id !== "instMsgIn" || !mestre()) return;
    const s = estado(); if (s.instavel) DB.put("estado", Object.assign({}, s, { id: "fang", msg: e.target.value.trim().slice(0, 120) }));
  });

  return { aplica, painel };
})();
window.INST = INST;
