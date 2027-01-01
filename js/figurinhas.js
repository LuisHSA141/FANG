"use strict";
// =====================================================================
// FANG // FIGURINHAS
// Cada operador monta as próprias figurinhas (recorte quadrado ou redondo, zoom, posição e texto)
// e manda no chat. Figurinha recebida pode ser salva na coleção.
// figurinhas: { id, dono, img (webp 320x320), criada }
// =====================================================================
const FIG = (() => {
  const LADO = 320, MAX = 80;
  const eu = () => APP.eu();
  const minhas = () => { const me = eu(); return me ? DB.list("figurinhas").filter(f => f.dono === me.id).sort((a, b) => (b.criada || 0) - (a.criada || 0)) : []; };
  const jaTenho = img => minhas().some(f => f.img === img);

  // ---------- escolher e mandar ----------
  function painel(aoEscolher) {
    let editando = false;
    const desenha = () => {
      const L = minhas();
      $("#figGrade").innerHTML = `<button class="fig-it fig-novo" data-fig-cria aria-label="Criar figurinha"><span>+</span><small>CRIAR</small></button>`
        + L.map(f => `<button class="fig-it${editando ? " ed" : ""}" data-fig="${E(f.id)}"><img src="${E(f.img)}" alt="figurinha">${editando ? "<i>×</i>" : ""}</button>`).join("");
      $("#figEd").textContent = editando ? "PRONTO" : "EDITAR";
      $("#figEd").hidden = !L.length;
      $("#figVazio").hidden = !!L.length;
    };
    UI.folha("FIGURINHAS", `<div class="fig-grade" id="figGrade"></div><p class="nota" id="figVazio">Você ainda não tem figurinhas. Toque em CRIAR e escolha uma imagem.</p>`,
      `<button class="btn" id="figEd">EDITAR</button>`);
    desenha();
    $("#folha").onclick = async e => {
      if (e.target.closest("#figEd")) { editando = !editando; desenha(); return; }
      if (e.target.closest("[data-fig-cria]")) { if (minhas().length >= MAX) { UI.toast(`LIMITE DE ${MAX} FIGURINHAS // APAGUE ALGUMA`, true); return; } const ok = await cria(); if (ok) painel(aoEscolher); return; }
      const b = e.target.closest("[data-fig]"); if (!b) return;
      if (editando) { if (await UI.pergunta("Apagar esta figurinha da sua coleção?", "APAGAR")) { DB.del("figurinhas", b.dataset.fig); } painel(aoEscolher); return; }
      const f = DB.get("figurinhas", b.dataset.fig); if (!f) return;
      UI.fechaFolha(); aoEscolher(f.img);
    };
  }

  // ---------- criar ----------
  const pegaArquivo = () => new Promise(ok => {
    const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
    i.onchange = () => { const f = i.files[0]; if (!f) return ok(null); const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(f); };
    i.click();
  });
  const carrega = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

  async function cria() {
    const src = await pegaArquivo(); if (!src) return false;
    const im = await carrega(src); if (!im) { UI.toast("NÃO DEU PARA ABRIR ESSA IMAGEM", true); return false; }
    return new Promise(ok => {
      // estado do recorte: zoom (1 = a imagem cobre o quadro) e deslocamento em px do quadro
      const st = { zoom: 1, x: 0, y: 0, forma: "quadrado", txt: "", pos: "baixo" };
      UI.folha("NOVA FIGURINHA", `
        <div class="fig-ed"><canvas id="figCv" width="${LADO}" height="${LADO}" aria-label="Arraste para posicionar"></canvas></div>
        <p class="nota fig-dica">Arraste a imagem para posicionar.</p>
        <label class="f"><span>Zoom</span><input type="range" id="figZoom" min="1" max="4" step="0.01" value="1"></label>
        <div class="seg" id="figForma"><button data-forma="quadrado" class="on">QUADRADO</button><button data-forma="redondo">REDONDO</button><button data-forma="livre">SEM CORTE</button></div>
        <label class="f"><span>Texto (opcional)</span><input class="in" id="figTxt" maxlength="40" placeholder="ex.: COPIADO"></label>
        <div class="seg" id="figPos"><button data-pos="cima">TEXTO EM CIMA</button><button data-pos="baixo" class="on">TEXTO EMBAIXO</button></div>`,
        `<button class="btn" data-fig-x>CANCELAR</button><button class="btn acc" data-fig-ok>SALVAR</button>`);
      const cv = $("#figCv"), x = cv.getContext("2d");
      const base = () => st.forma === "livre" ? Math.min(LADO / im.width, LADO / im.height) : Math.max(LADO / im.width, LADO / im.height);
      function limita() {
        const k = base() * st.zoom, w = im.width * k, h = im.height * k;
        const mx = Math.max(0, (w - LADO) / 2), my = Math.max(0, (h - LADO) / 2);
        st.x = Math.max(-mx, Math.min(mx, st.x)); st.y = Math.max(-my, Math.min(my, st.y));
      }
      function desenha(exporta) {
        limita();
        x.clearRect(0, 0, LADO, LADO); x.save();
        if (st.forma === "redondo") { x.beginPath(); x.arc(LADO / 2, LADO / 2, LADO / 2 - 2, 0, Math.PI * 2); x.clip(); }
        const k = base() * st.zoom, w = im.width * k, h = im.height * k;
        x.drawImage(im, (LADO - w) / 2 + st.x, (LADO - h) / 2 + st.y, w, h);
        x.restore();
        if (st.txt) {
          const t = st.txt.toUpperCase(); let fs = 46;
          x.font = `700 ${fs}px "Chakra Petch", Impact, sans-serif`;
          while (x.measureText(t).width > LADO - 24 && fs > 18) { fs -= 2; x.font = `700 ${fs}px "Chakra Petch", Impact, sans-serif`; }
          x.textAlign = "center"; x.textBaseline = st.pos === "cima" ? "top" : "bottom";
          const ty = st.pos === "cima" ? 14 : LADO - 12;
          x.lineJoin = "round"; x.lineWidth = Math.max(5, fs / 6); x.strokeStyle = "#0b0c0d"; x.strokeText(t, LADO / 2, ty);
          x.fillStyle = "#f2f1ea"; x.fillText(t, LADO / 2, ty);
        }
        if (!exporta && st.forma !== "livre") {   // guia do recorte (não vai para a figurinha)
          x.save(); x.strokeStyle = "rgba(242,169,59,.6)"; x.setLineDash([6, 5]); x.lineWidth = 1.5;
          if (st.forma === "redondo") { x.beginPath(); x.arc(LADO / 2, LADO / 2, LADO / 2 - 2, 0, Math.PI * 2); x.stroke(); } else x.strokeRect(1, 1, LADO - 2, LADO - 2);
          x.restore();
        }
      }
      desenha();
      // arrastar para posicionar
      let arr = null;
      cv.onpointerdown = e => { arr = { px: e.clientX, py: e.clientY, x: st.x, y: st.y, r: cv.getBoundingClientRect() }; cv.setPointerCapture(e.pointerId); };
      cv.onpointermove = e => { if (!arr) return; const s = LADO / arr.r.width; st.x = arr.x + (e.clientX - arr.px) * s; st.y = arr.y + (e.clientY - arr.py) * s; desenha(); };
      cv.onpointerup = cv.onpointercancel = () => { arr = null; };
      cv.onwheel = e => { e.preventDefault(); st.zoom = Math.max(1, Math.min(4, st.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); $("#figZoom").value = st.zoom; desenha(); };
      $("#figZoom").oninput = e => { st.zoom = +e.target.value; desenha(); };
      $("#figTxt").oninput = e => { st.txt = e.target.value.trim(); desenha(); };
      const seg = (id, campo) => { $(id).onclick = e => { const b = e.target.closest("button"); if (!b) return; st[campo] = b.dataset[campo]; [...$(id).children].forEach(o => o.classList.toggle("on", o === b)); desenha(); }; };
      seg("#figForma", "forma"); seg("#figPos", "pos");
      $("#folha").onclick = e => {
        if (e.target.closest("[data-fig-x]")) { UI.fechaFolha(); ok(false); return; }
        if (!e.target.closest("[data-fig-ok]")) return;
        desenha(true);
        let d = cv.toDataURL("image/webp", .85); if (!d.startsWith("data:image/webp")) d = cv.toDataURL("image/png");
        DB.put("figurinhas", { dono: eu().id, img: d, criada: Date.now() });
        UI.fechaFolha(); UI.toast("FIGURINHA CRIADA"); ok(true);
      };
    });
  }

  // ---------- figurinha recebida ----------
  function ver(img, minha) {
    const tenho = jaTenho(img);
    UI.folha("FIGURINHA", `<div class="fig-ver"><img src="${E(img)}" alt="figurinha"></div>`,
      minha || tenho ? `<span class="nota">${tenho ? "JÁ ESTÁ NAS SUAS FIGURINHAS" : ""}</span>` : `<button class="btn acc" data-fig-salva>SALVAR NAS MINHAS FIGURINHAS</button>`);
    $("#folha").onclick = e => {
      if (!e.target.closest("[data-fig-salva]")) return;
      if (minhas().length >= MAX) { UI.toast(`LIMITE DE ${MAX} FIGURINHAS // APAGUE ALGUMA`, true); return; }
      DB.put("figurinhas", { dono: eu().id, img, criada: Date.now() });
      UI.fechaFolha(); UI.toast("FIGURINHA SALVA");
    };
  }
  return { painel, cria, ver };
})();
window.FIG = FIG;
