"use strict";
// =====================================================================
// FANG // CONFIGURAÇÕES (por operador, guardadas neste aparelho)
// modo escuro, sons da interface e notificações do aparelho
// =====================================================================
const CFG = (() => {
  const PADRAO = { escuro: true, som: true, vol: 0.6, notif: false };
  const chave = () => "fang_pref_" + ((APP.eu() || {}).id || "anon");
  function prefs() { try { return Object.assign({}, PADRAO, JSON.parse(localStorage.getItem(chave()) || "{}")); } catch (e) { return { ...PADRAO }; } }
  function salva(p) { try { localStorage.setItem(chave(), JSON.stringify(p)); } catch (e) {} aplica(); }

  // tema: dentro do app vale a escolha do operador; a tela de entrada segue o último modo usado neste aparelho
  const K_ULT = "fang_tema_ultimo";
  function aplica() {
    const dentro = document.body.classList.contains("dentro");
    let escuro = true;
    if (dentro) { escuro = prefs().escuro; try { localStorage.setItem(K_ULT, escuro ? "escuro" : "claro"); } catch (e) {} }
    else { try { escuro = localStorage.getItem(K_ULT) !== "claro"; } catch (e) {} }
    document.body.classList.toggle("claro", !escuro);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = escuro ? "#0b0c0d" : "#d6d7d2";
  }

  // ---------- sons: os mesmos da Ficha 141 ----------
  const SFX = { hover: "sons/Passar mouse em cima.mp3", clique: "sons/clicar 1.mp3", errado: "sons/Clicar errado.mp3", abrir: "sons/Abrir.mp3", fechar: "sons/Fechar.mp3", estatica: "sons/sinal-perdido.mp3" };
  const base = {};
  Object.entries(SFX).forEach(([k, f]) => { const a = new Audio(encodeURI(f)); a.preload = "auto"; base[k] = a; });
  // mensagem nova e transmissão: bipes curtos de rádio, gerados na hora
  let ctx = null;
  function audio() {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function bip(a, f, ini, dur, vol) {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + ini;
    o.type = "square"; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.setValueAtTime(vol, t + dur - 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  // chiado curto de rádio (ruído filtrado), como o squelch de um rádio de campo
  function chiado(a, ini, dur, vol) {
    const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + ini;
    src.buffer = buf; bp.type = "bandpass"; bp.frequency.value = 2200; bp.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(a.destination); src.start(t);
  }
  const RADIO = {
    msg: (a, v) => { chiado(a, 0, 0.05, v * 0.5); bip(a, 1250, 0.05, 0.06, v); bip(a, 1650, 0.12, 0.07, v); },
    transm: (a, v) => { chiado(a, 0, 0.08, v * 0.6); [0, 1, 2].forEach(i => { bip(a, 980, 0.09 + i * 0.2, 0.08, v); bip(a, 1470, 0.17 + i * 0.2, 0.08, v); }); chiado(a, 0.72, 0.06, v * 0.45); },
  };
  // o jogador pode trocar o som de mensagem e o de transmissão por um arquivo dele (fica neste aparelho)
  const LIM_BYTES = 600 * 1024, LIM_SEG = 10;
  const chaveArq = k => "fang_somarq_" + ((APP.eu() || {}).id || "anon") + "_" + k;
  function arquivo(k) { try { return JSON.parse(localStorage.getItem(chaveArq(k)) || "null"); } catch (e) { return null; } }
  function escolheArquivo(k) {
    return new Promise(ok => {
      const i = document.createElement("input"); i.type = "file"; i.accept = "audio/*";
      i.onchange = () => {
        const f = i.files[0]; if (!f) return ok(false);
        if (f.size > LIM_BYTES) { UI.toast("ARQUIVO GRANDE DEMAIS // ATÉ 600 KB", true); return ok(false); }
        const r = new FileReader();
        r.onload = () => {
          const a = new Audio(); let feito = false;
          a.onloadedmetadata = () => {
            if (feito) return; feito = true;
            if (isFinite(a.duration) && a.duration > LIM_SEG) { UI.toast(`SOM LONGO DEMAIS // ATÉ ${LIM_SEG} SEGUNDOS`, true); return ok(false); }
            try { localStorage.setItem(chaveArq(k), JSON.stringify({ nome: f.name, dados: r.result })); } catch (e) { UI.toast("SEM ESPAÇO NO APARELHO PARA ESSE SOM", true); return ok(false); }
            UI.toast("SOM TROCADO"); ok(true);
          };
          a.onerror = () => { if (feito) return; feito = true; UI.toast("NÃO DEU PARA TOCAR ESSE ARQUIVO", true); ok(false); };
          a.src = r.result;
        };
        r.onerror = () => { UI.toast("NÃO DEU PARA LER ESSE ARQUIVO", true); ok(false); };
        r.readAsDataURL(f);
      };
      i.click();
    });
  }
  let ultHover = 0;
  function toca(k) {
    const p = prefs();
    if (!p.som || p.vol <= 0) return;
    const arq = RADIO[k] && arquivo(k);
    if (arq) { try { const a = new Audio(arq.dados); a.volume = Math.min(1, .7 * p.vol); a.play().catch(() => {}); } catch (e) {} return; }
    if (RADIO[k]) { try { const a = audio(); if (a) RADIO[k](a, 0.12 * p.vol); } catch (e) {} return; }
    if (!base[k]) return;
    if (k === "hover") { const t = performance.now(); if (t - ultHover < 45) return; ultHover = t; }
    try { const a = base[k].cloneNode(); a.volume = Math.min(1, .55 * p.vol * (k === "hover" ? .6 : 1)); a.play().catch(() => {}); } catch (e) {}
  }
  // clique e passar o mouse, como na ficha (o passar do mouse só onde existe mouse)
  const ALVO = "button,.btn,.chip,.li,.dos,.cfg-it,select,[data-aba]";
  document.addEventListener("click", e => { const b = e.target.closest(ALVO); if (b && !b.disabled && !b.closest("[data-folha-x]")) toca("clique"); }, true);
  let sobre = null;
  document.addEventListener("pointerover", e => {
    if (e.pointerType !== "mouse") return;
    const b = e.target.closest(ALVO); if (b === sobre) return; sobre = b; if (b && !b.disabled) toca("hover");
  });

  // ---------- notificações do aparelho ----------
  const temNotif = () => "Notification" in window;
  function estadoNotif() {
    if (!temNotif()) return "Este navegador não tem notificações.";
    if (Notification.permission === "denied") return "Bloqueadas no navegador. Libere nas permissões do site para usar.";
    if (Notification.permission === "granted") return prefs().notif ? "Ligadas. Chegam quando o FANG está em segundo plano." : "Permitidas, mas desligadas aqui.";
    return "Ao ligar, o navegador vai pedir permissão.";
  }
  async function pedeNotif() {
    if (!temNotif()) { UI.toast("SEM NOTIFICAÇÕES NESTE NAVEGADOR", true); return false; }
    let p = Notification.permission;
    if (p === "default") { try { p = await Notification.requestPermission(); } catch (e) { p = "denied"; } }
    if (p !== "granted") { UI.toast("NOTIFICAÇÕES NÃO PERMITIDAS", true); return false; }
    return true;
  }
  function notifica(titulo, corpo, tag) {
    if (!prefs().notif || !temNotif() || Notification.permission !== "granted") return;
    if (document.visibilityState === "visible") return;   // com o app na tela, o aviso já aparece nele
    try { const n = new Notification(titulo, { body: corpo, tag, icon: "img/icone.svg" }); n.onclick = () => { window.focus(); n.close(); }; } catch (e) {}
  }
  // chamado pelo chat quando chega mensagem de outra pessoa
  function aviso(m, quem, txt) {
    toca(m.transm ? "transm" : "msg");
    notifica(m.transm ? `▲ TRANSMISSÃO // ${quem}` : `FANG // ${quem}`, txt, m.conv);
  }

  // ---------- tela ----------
  const lig = (id, on, nome, desc) => `<label class="cfg-it"><span><b>${nome}</b><small>${desc}</small></span><input type="checkbox" class="tg" id="${id}"${on ? " checked" : ""}></label>`;
  function tela() {
    const p = prefs();
    return `<h3>VISUAL</h3>
      <div class="cfg">${lig("cfEscuro", p.escuro, "Modo escuro", "Desligado, o FANG usa o papel claro de dossiê. A tela de seleção de operador também segue esta escolha.")}</div>
      <h3>SOM</h3>
      <div class="cfg">${lig("cfSom", p.som, "Sons da interface", "Clique, passar o mouse, janelas e erro com os sons da Ficha 141. Mensagem nova e transmissão podem ter o seu próprio som.")}
        <label class="cfg-it${p.som ? "" : " off"}" id="cfVolL"><span><b>Volume</b><small id="cfVolN">${Math.round(p.vol * 100)}%</small></span><input type="range" id="cfVol" min="0" max="1" step="0.05" value="${p.vol}"></label>
        ${[["msg", "Som de mensagem nova"], ["transm", "Som de transmissão"]].map(([k, n]) => { const a = arquivo(k); return `<div class="cfg-it cfg-som"><span><b>${n}</b><small>${a ? "Arquivo: " + E(a.nome) : "Padrão: bipe de rádio"}</small></span>
          <span class="cfg-bt"><button class="btn sm" data-cf-teste="${k}">TESTAR</button><button class="btn sm" data-cf-arq="${k}">${a ? "TROCAR" : "ESCOLHER ARQUIVO"}</button>${a ? `<button class="btn sm" data-cf-pad="${k}">PADRÃO</button>` : ""}</span></div>`; }).join("")}
        <p class="nota">Pode usar MP3, WAV ou OGG de até 10 segundos e 600 KB. O som fica guardado neste aparelho, só para você.</p></div>
      <h3>NOTIFICAÇÕES</h3>
      <div class="cfg">${lig("cfNotif", p.notif && temNotif() && Notification.permission === "granted", "Notificações do aparelho", "Avisa de mensagens novas quando o FANG não está na tela.")}
        <p class="nota" id="cfNotifE">${estadoNotif()}</p></div>
      <p class="nota">As configurações valem só para este operador, neste aparelho.</p>`;
  }
  function liga(raiz) {   // raiz: o contêiner da própria tela (some quando troca de aba)
    raiz.onchange = async e => {
      const p = prefs(), t = e.target;
      if (t.id === "cfEscuro") { p.escuro = t.checked; salva(p); }
      if (t.id === "cfSom") { p.som = t.checked; salva(p); $("#cfVolL", raiz).classList.toggle("off", !p.som);  }
      if (t.id === "cfNotif") {
        if (t.checked && !(await pedeNotif())) t.checked = false;
        p.notif = t.checked; salva(p); $("#cfNotifE", raiz).textContent = estadoNotif();
        if (p.notif) UI.toast("NOTIFICAÇÕES LIGADAS");
      }
    };
    raiz.oninput = e => { if (e.target.id !== "cfVol") return; const p = prefs(); p.vol = +e.target.value; salva(p); $("#cfVolN", raiz).textContent = Math.round(p.vol * 100) + "%"; };
    raiz.onclick = async e => {
      const ar = e.target.closest("[data-cf-arq]"); if (ar) { if (await escolheArquivo(ar.dataset.cfArq)) { raiz.innerHTML = tela(); setTimeout(() => toca(ar.dataset.cfArq), 150); } return; }
      const pd = e.target.closest("[data-cf-pad]"); if (pd) { try { localStorage.removeItem(chaveArq(pd.dataset.cfPad)); } catch (x) {} raiz.innerHTML = tela(); UI.toast("SOM PADRÃO"); return; }
      const b = e.target.closest("[data-cf-teste]"); if (!b) return; if (!prefs().som) { UI.toast("LIGUE OS SONS PARA TESTAR", true); return; } setTimeout(() => toca(b.dataset.cfTeste), 120);
    };
  }
  return { prefs, aplica, toca, aviso, tela, liga };
})();
window.CFG = CFG;
