"use strict";
// FANG // utilidades de tela (escape, avisos, janelas, imagens)
const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const norm = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const UI = (() => {
  let tt = 0;
  const som = k => { if (window.CFG) CFG.toca(k); };   // sons da Ficha 141 (js/config.js)
  function toast(msg, erro) {
    const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (erro ? " err" : ""); if (erro) som("errado");
    clearTimeout(tt); tt = setTimeout(() => t.className = "toast", 2600);
  }
  // janela de baixo para cima (folha), com título, corpo e botões
  // janela (folha): entra e sai com animação; abrir outra durante a saída cancela o fechamento
  let fechando = 0;
  function folha(titulo, corpo, botoes = "", opc = {}) {
    const f = $("#folha"); if (f.hidden) som("abrir");
    clearTimeout(fechando); fechando = 0; const troca = !f.hidden && f.classList.contains("on");
    f.innerHTML = `<div class="folha-in${opc.larga ? " larga" : ""}" role="dialog" aria-label="${E(titulo)}"><header><b>${E(titulo)}</b><button class="ico" data-folha-x aria-label="Fechar">×</button></header><div class="folha-b">${corpo}</div>${botoes ? `<footer>${botoes}</footer>` : ""}</div>`;
    f.hidden = false;
    if (troca) { f.classList.add("on"); const p = f.firstElementChild; p.classList.add("troca"); setTimeout(() => p.classList.remove("troca"), 260); }   // janela seguida de outra: só o conteúdo muda
    else requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add("on")));
    const foco = f.querySelector("[autofocus]"); if (foco && !matchMedia("(pointer:coarse)").matches) setTimeout(() => foco.focus(), 60);
    return f;
  }
  function fechaFolha() {
    const f = $("#folha"); if (f.hidden || fechando) return;
    som("fechar"); f.classList.remove("on");
    fechando = setTimeout(() => { fechando = 0; f.hidden = true; f.innerHTML = ""; }, 200);
  }
  // animação de entrada num elemento (troca de aba, conversa aberta etc.)
  function anima(el, cls, ms = 320) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); clearTimeout(el._anim); el._anim = setTimeout(() => el.classList.remove(cls), ms); }
  function pergunta(txt, sim = "CONFIRMAR", nao = "CANCELAR") {
    return new Promise(ok => {
      folha("CONFIRMAÇÃO", `<p class="txt">${E(txt)}</p>`, `<button class="btn" data-r="0">${nao}</button><button class="btn acc" data-r="1">${sim}</button>`);
      const f = $("#folha");
      const h = e => { const b = e.target.closest("[data-r],[data-folha-x]"); if (!b || (e.target === f && !b)) return; f.removeEventListener("click", h, true); fechaFolha(); ok(b.dataset.r === "1"); };
      f.addEventListener("click", h, true);
    });
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-folha-x]") || e.target.id === "folha") fechaFolha(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#folha").hidden) fechaFolha(); });

  // imagem do aparelho -> webp pequeno (dataURL)
  function reduzImagem(arq, lado = 900, q = .82) {
    return new Promise((ok, erro) => {
      if (!arq || !/^image\//.test(arq.type)) return erro(new Error("tipo"));
      if (arq.size > 15e6) return erro(new Error("grande"));
      const r = new FileReader();
      r.onload = () => { const im = new Image(); im.onload = () => {
        const k = Math.min(1, lado / Math.max(im.width, im.height)), c = document.createElement("canvas");
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        let d = c.toDataURL("image/webp", q); if (!d.startsWith("data:image/webp")) d = c.toDataURL("image/jpeg", q);
        ok(d);
      }; im.onerror = () => erro(new Error("ler")); im.src = r.result; };
      r.onerror = () => erro(new Error("ler")); r.readAsDataURL(arq);
    });
  }
  // abre o seletor de arquivo e devolve a imagem já reduzida
  function pedeImagem(lado) {
    return new Promise(ok => {
      const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
      i.onchange = async () => { const f = i.files[0]; if (!f) return ok(null); try { ok(await reduzImagem(f, lado)); } catch (e) { toast(e.message === "grande" ? "IMAGEM GRANDE DEMAIS" : "NÃO FOI POSSÍVEL USAR ESSA IMAGEM", true); ok(null); } };
      i.click();
    });
  }
  async function sha(t) {
    if (!(window.crypto && crypto.subtle)) return "";
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  }
  const hora = ts => new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  function quando(ts) {
    const d = new Date(ts), h = new Date();
    if (d.toDateString() === h.toDateString()) return hora(ts);
    const ontem = new Date(h); ontem.setDate(h.getDate() - 1);
    if (d.toDateString() === ontem.toDateString()) return "ONTEM";
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  }
  // foto ou iniciais
  function avatar(p, cls = "") {
    if (!p) return `<span class="av ${cls}">?</span>`;
    if (p.foto) return `<img class="av ${cls}" src="${E(p.foto)}" alt="">`;
    const ini = String(p.cod || p.nome || "?").replace(/[^A-Za-zÀ-ú0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";
    return `<span class="av ${cls}" style="--h:${hue(p.id || p.nome)}">${E(ini)}</span>`;
  }
  const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  return { toast, folha, fechaFolha, anima, pergunta, reduzImagem, pedeImagem, sha, hora, quando, avatar };
})();
window.UI = UI;
