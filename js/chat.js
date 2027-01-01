"use strict";
// =====================================================================
// FANG // CHAT
// convs: { id, tipo: "grupo" | "dm" | "equipe" | "npc", nome, membros: [ids] | ["*"] (todos), npc, criada, ult }
//   grupo  = canal de todo mundo      dm = dois operadores
//   equipe = grupo criado por alguém  npc = um NPC do mestre falando com operador(es)
// msgs:  { id, conv, de, npc, txt, img, item: { cod, nome, tipo, desc }, transm, ts }
// lidos: { id: operador, [conv]: ts da última leitura }
// O mestre vê todas as conversas e pode falar em qualquer uma, como ele mesmo ou como um NPC.
// =====================================================================
const CHAT = (() => {
  let aberta = null, falarComo = "";   // falarComo: "" = eu, ou id de NPC
  let raiz = null;
  const ultRender = {};   // conversa -> horário da última mensagem já desenhada
  const rascunhos = {};   // texto não enviado de cada conversa
  const TIPO_ITEM = { A: "ARMA", E: "EQUIPAMENTO", I: "ITEM DA MALETA", B: "ITEM DE BOLSO", T: "TÍTULO", L: "TALENTO", H: "HABILIDADE ÚNICA" };

  const eu = () => APP.eu();
  const mestre = () => APP.ehMestre();
  const nomeUser = id => { const u = DB.get("users", id); return u ? u.cod : "DESCONHECIDO"; };
  const todos = c => c.membros === "*" || (Array.isArray(c.membros) && c.membros.includes("*"));   // "*" = canal de todos
  const membros = c => todos(c) ? DB.list("users").map(u => u.id) : (c.membros || []);
  const participa = (c, uid) => todos(c) || (c.membros || []).includes(uid);
  function visiveis() {
    const me = eu(); if (!me) return [];
    return DB.list("convs").filter(c => mestre() || participa(c, me.id)).sort((a, b) => (b.id === "grupo") - (a.id === "grupo") || (b.ult || 0) - (a.ult || 0));
  }
  const msgsDe = cid => DB.list("msgs").filter(m => m.conv === cid).sort((a, b) => a.ts - b.ts);
  const lidoEm = (uid, cid) => ((DB.get("lidos", uid) || {})[cid]) || 0;
  function naoLidas(c) { const me = eu(); const t = lidoEm(me.id, c.id); return DB.list("msgs").filter(m => m.conv === c.id && m.ts > t && m.de !== me.id).length; }
  function marcaLido(cid) {
    const me = eu(); if (!me) return;
    const ult = msgsDe(cid).pop(); if (!ult) return;
    const ts = ult.ts;
    if (lidoEm(me.id, cid) >= ts) return;
    const l = DB.get("lidos", me.id) || { id: me.id }; l[cid] = ts; DB.put("lidos", l);
  }
  function titulo(c) {
    const me = eu();
    if (c.tipo === "grupo" || c.tipo === "equipe") return c.nome;
    if (c.tipo === "npc") { const n = DB.get("npcs", c.npc); const alvo = (c.membros || []).map(nomeUser).join(", "); return mestre() ? `${n ? n.nome : "NPC"} → ${alvo}` : (n ? n.nome : "CONTATO DESCONHECIDO"); }
    const outros = (c.membros || []).filter(id => id !== me.id);
    if (mestre() && !(c.membros || []).includes(me.id)) return (c.membros || []).map(nomeUser).join(" ↔ ");
    return outros.map(nomeUser).join(", ") || "CONVERSA";
  }
  function avatarConv(c) {
    if (c.tipo === "npc") return UI.avatar(DB.get("npcs", c.npc));
    if (c.tipo === "dm") { const me = eu(); const o = (c.membros || []).find(id => id !== me.id) || c.membros[0]; return UI.avatar(DB.get("users", o)); }
    return `<span class="av grp">${c.tipo === "grupo" ? "141" : E(String(c.nome || "G").slice(0, 2).toUpperCase())}</span>`;
  }
  function previa(m) {
    if (!m) return "Sem mensagens";
    const quem = m.npc ? (DB.get("npcs", m.npc) || {}).nome || "NPC" : m.de === eu().id ? "Você" : nomeUser(m.de);
    const o = m.item ? `[${m.item.nome || "ITEM"}]` : m.fig ? "[FIGURINHA]" : m.img ? "[FOTO]" : m.txt;
    return `${quem}: ${o}`;
  }

  // ---------- tela ----------
  function abre(v) {
    raiz = v;
    v.innerHTML = `<div class="chat"><aside class="ch-lista" id="chLista"></aside><section class="ch-conv" id="chConv"></section></div>`;
    if (aberta && !DB.get("convs", aberta)) aberta = null;
    desenhaLista(); desenhaConv();
  }
  function atualiza() { if (!raiz || !raiz.isConnected) return; desenhaLista(); desenhaConv(true); }
  function desenhaLista() {
    const el = $("#chLista", raiz); if (!el) return;
    const L = visiveis(), me = eu();
    el.innerHTML = `<div class="ch-lh"><b>CONVERSAS</b><button class="btn sm acc" data-ch-nova>+ NOVA</button></div>
      ${mestre() ? '<p class="nota ch-mon">MODO MESTRE // TODAS AS CONVERSAS VISÍVEIS</p>' : ""}
      <div class="ch-itens">${L.map(c => { const ult = msgsDe(c.id).pop(), n = naoLidas(c), dele = participa(c, me.id);
        return `<button class="ch-it${c.id === aberta ? " on" : ""}${!dele ? " alheia" : ""}" data-ch-abre="${E(c.id)}">${avatarConv(c)}<span class="ch-it-t"><b>${E(titulo(c))}</b><small>${E(previa(ult))}</small></span><span class="ch-it-m"><small>${ult ? UI.quando(ult.ts) : ""}</small>${n ? `<em>${n}</em>` : ""}</span></button>`; }).join("")}</div>`;
    contaBadge();
  }
  function contaBadge() {
    const me = eu(); if (!me) return;
    const total = visiveis().filter(c => mestre() ? participa(c, me.id) || c.tipo === "npc" || c.id === "grupo" : true).reduce((t, c) => t + naoLidas(c), 0);
    const b = $("#bd-chat"); if (b) { b.hidden = !total; b.textContent = total > 99 ? "99+" : total; }
  }
  function desenhaConv(manter) {
    const el = $("#chConv", raiz); if (!el) return;
    const ch = raiz.querySelector(".chat");
    const c = aberta && DB.get("convs", aberta);
    ch.classList.toggle("com-conv", !!c);
    if (!c) { el.innerHTML = `<div class="ch-vazio"><b>FANG // CANAL SEGURO</b><p class="nota">Escolha uma conversa ou comece uma nova.</p></div>`; return; }
    const me = eu(), L = msgsDe(c.id), box = $(".ch-msgs", el), noFim = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    const tAnt = $("#chTxt", el); if (tAnt && tAnt.dataset.conv) rascunhos[tAnt.dataset.conv] = tAnt.value;
    const rascunho = rascunhos[c.id] || "", focado = document.activeElement === tAnt;
    const npcs = DB.list("npcs");
    if (c.tipo === "npc" && mestre() && !falarComo) falarComo = c.npc;
    const outroLido = c.tipo === "dm" ? Math.max(0, ...(c.membros || []).filter(id => id !== me.id).map(id => lidoEm(id, c.id))) : 0;
    let dia = "";
    const linhas = L.map(m => {
      const d = new Date(m.ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
      const sep = d !== dia ? (dia = d, `<div class="ch-dia">${E(d.toUpperCase())}</div>`) : "";
      const minha = m.de === me.id && !(m.npc && !mestre()), npc = m.npc && DB.get("npcs", m.npc);
      const autor = npc ? npc : DB.get("users", m.de);
      const nomeA = npc ? npc.nome : autor ? autor.cod : "DESCONHECIDO";
      const marcaM = mestre() && m.npc ? ` <i class="ch-por">via ${E(nomeUser(m.de))}</i>` : "";
      const corpo = (m.img ? `<button class="ch-img" data-ch-img="${E(m.id)}"><img src="${E(m.img)}" alt="foto"></button>` : "")
        + (m.fig ? `<button class="ch-fig" data-ch-fig="${E(m.id)}"><img src="${E(m.fig)}" alt="figurinha"></button>` : "")
        + (m.item ? cartaoItem(m) : "")
        + (m.txt ? `<p>${E(m.txt).replace(/\n/g, "<br>")}</p>` : "");
      const visto = minha && c.tipo === "dm" && outroLido >= m.ts ? " · VISTO" : "";
      // figurinha: sem balão, a imagem solta
      if (m.fig && !m.transm) return sep + `<article class="ch-m fig${minha ? " eu" : ""}">${minha ? "" : UI.avatar(autor, "p")}<div class="ch-figw">${minha && !m.npc ? "" : `<b class="ch-aut">${E(nomeA)}${marcaM}</b>`}<button class="ch-fig" data-ch-fig="${E(m.id)}"><img src="${E(m.fig)}" alt="figurinha"></button><small>${UI.hora(m.ts)}${visto}</small></div></article>`;
      if (m.transm) return sep + `<article class="ch-m transm"><header>▲ TRANSMISSÃO // ${E(nomeA)}${marcaM}</header>${corpo}<small>${UI.hora(m.ts)}</small></article>`;
      return sep + `<article class="ch-m${minha ? " eu" : ""}">${minha ? "" : UI.avatar(autor, "p")}<div class="ch-bal">${minha && !m.npc ? "" : `<b class="ch-aut">${E(nomeA)}${marcaM}</b>`}${corpo}<small>${UI.hora(m.ts)}${visto}</small></div></article>`;
    }).join("") || `<p class="nota ch-ini">Início da conversa.</p>`;
    const podeFalar = mestre() || participa(c, me.id);
    const info = c.tipo === "grupo" ? "TODOS OS OPERADORES" : c.tipo === "npc" ? (mestre() ? "CONVERSA DE NPC // SÓ VOCÊ RESPONDE COMO ELE" : "CONTATO EXTERNO") : membros(c).map(nomeUser).join(", ");
    el.innerHTML = `<header class="ch-ch"><button class="ico ch-volta" data-ch-volta aria-label="Voltar">‹</button>${avatarConv(c)}<span><b>${E(titulo(c))}</b><small>${E(info)}</small></span>${(c.tipo === "equipe" && (mestre() || c.criador === me.id)) || (mestre() && c.id !== "grupo") ? `<button class="ico" data-ch-cfg aria-label="Opções">⋯</button>` : ""}</header>
      <div class="ch-msgs" id="chMsgs">${linhas}</div>
      ${podeFalar ? `<footer class="ch-env">
        ${mestre() ? `<label class="ch-como"><span>FALAR COMO</span><select class="in" id="chComo"><option value="">${E(me.cod)} (MESTRE)</option>${npcs.map(n => `<option value="${E(n.id)}"${falarComo === n.id ? " selected" : ""}>${E(n.nome)}</option>`).join("")}</select>${c.id === "grupo" ? `<label class="ch-tr"><input type="checkbox" id="chTransm"> TRANSMISSÃO</label>` : ""}</label>` : ""}
        <div class="ch-linha"><button class="ico" data-ch-anexo aria-label="Anexar">＋</button><button class="ico ch-figb" data-ch-figs aria-label="Figurinhas" title="Figurinhas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v10l-6 6H4z M14 20v-6h6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9" cy="10" r="1.2" fill="currentColor"/><circle cx="15" cy="10" r="1.2" fill="currentColor"/></svg></button><textarea class="in" id="chTxt" data-conv="${E(c.id)}" rows="1" placeholder="Mensagem" maxlength="4000">${E(rascunho)}</textarea><button class="btn acc ch-envia" data-ch-envia aria-label="Enviar">ENVIAR</button></div>
      </footer>` : ""}`;
    const nb = $("#chMsgs", el); if (!manter || noFim) nb.scrollTop = nb.scrollHeight;
    // só as mensagens que acabaram de chegar ganham a animação de entrada
    const maxTs = L.length ? L[L.length - 1].ts : 0, antes = ultRender[c.id];
    if (antes != null && maxTs > antes) { const novas = L.filter(m => m.ts > antes).length, arts = nb.querySelectorAll(".ch-m"); [...arts].slice(-novas).forEach(a => a.classList.add("novo")); }
    ultRender[c.id] = maxTs;
    const tN = $("#chTxt", el); if (tN) { ajustaAltura(tN); if (focado) { tN.focus(); tN.setSelectionRange(tN.value.length, tN.value.length); } }
    if (document.visibilityState === "visible") marcaLido(c.id);
  }
  function cartaoItem(m) {
    const it = m.item;
    return `<div class="ch-item"><small>${E(TIPO_ITEM[it.tipo] || "ITEM")}</small><b>${E(it.nome || "Item")}</b>${it.desc ? `<p>${E(it.desc.slice(0, 160))}${it.desc.length > 160 ? "…" : ""}</p>` : ""}<button class="btn sm" data-ch-copia="${E(m.id)}">COPIAR CÓDIGO PARA A FICHA</button></div>`;
  }

  // ---------- enviar ----------
  function envia(extra = {}) {
    const c = DB.get("convs", aberta); if (!c) return;
    const me = eu(), t = $("#chTxt", raiz), txt = (extra.txt ?? (t ? t.value : "")).trim();
    if (!txt && !extra.img && !extra.item && !extra.fig) return;
    const tr = $("#chTransm", raiz);
    const m = { conv: c.id, de: me.id, npc: mestre() ? (falarComo || null) : null, txt, ts: Date.now() };
    if (extra.img) m.img = extra.img;
    if (extra.item) m.item = extra.item;
    if (extra.fig) m.fig = extra.fig;
    if (tr && tr.checked) m.transm = true;
    if (t && extra.txt == null) { t.value = ""; rascunhos[c.id] = ""; }
    DB.put("msgs", m); DB.patch("convs", c.id, { ult: m.ts });
    const tN = $("#chTxt", raiz); if (tN && extra.txt == null) { ajustaAltura(tN); tN.focus(); }
  }
  function ajustaAltura(t) { t.style.height = "auto"; t.style.height = Math.min(140, t.scrollHeight) + "px"; }

  // ---------- código de item da ficha ----------
  const unb64 = t => { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  async function leCodigo(txt) {
    const m = /141\.([AEIBTLH])\.([zj])([A-Za-z0-9_-]+)/.exec(String(txt || ""));
    if (!m) throw new Error("formato");
    let bytes = unb64(m[3]);
    if (m[2] === "z") { if (!window.DecompressionStream) throw new Error("navegador"); bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); }
    const o = JSON.parse(new TextDecoder().decode(bytes));
    return { cod: m[0], tipo: m[1], nome: String(o.name || ""), desc: String(o.desc || "") };
  }
  function pedeItem() {
    UI.folha("ENVIAR ITEM DA FICHA", `<p class="nota">Na ficha, toque em ⧉ no card do item para gerar o código e cole aqui. Quem receber copia o código e usa ⇩ RECEBER na própria ficha.</p><textarea class="in" id="fItem" rows="4" placeholder="141.A.z..." autofocus></textarea>`, `<button class="btn acc" data-item-ok>ENVIAR</button>`);
    $("#folha").onclick = async e => {
      if (!e.target.closest("[data-item-ok]")) return;
      try { const it = await leCodigo($("#fItem").value); UI.fechaFolha(); envia({ item: it, txt: "" }); }
      catch (er) { UI.toast(er.message === "navegador" ? "ESTE NAVEGADOR NÃO LÊ ESSE CÓDIGO" : "CÓDIGO INVÁLIDO", true); }
    };
  }
  function anexo() {
    UI.folha("ANEXAR", `<div class="menu"><button class="btn" data-anx="foto">FOTO</button><button class="btn" data-anx="item">ITEM DA FICHA</button></div>`);
    $("#folha").onclick = async e => {
      const b = e.target.closest("[data-anx]"); if (!b) return;
      UI.fechaFolha();
      if (b.dataset.anx === "foto") { const d = await UI.pedeImagem(1280); if (d) envia({ img: d, txt: "" }); }
      else pedeItem();
    };
  }

  // ---------- nova conversa ----------
  function nova() {
    const me = eu();
    const ops = DB.list("users").filter(u => u.id !== me.id && u.papel !== "mestre");
    const outros = DB.list("users").filter(u => u.id !== me.id);
    const npcs = DB.list("npcs");
    const ck = (L, nome) => L.map(u => `<label class="ck-op"><input type="checkbox" name="${nome}" value="${E(u.id)}">${UI.avatar(u, "p")}<span>${E(u.cod || u.nome)}</span></label>`).join("");
    UI.folha("NOVA CONVERSA", `
      <div class="seg" role="tablist"><button class="on" data-nv="dm">PRIVADA</button><button data-nv="equipe">GRUPO</button>${mestre() ? '<button data-nv="npc">COMO NPC</button>' : ""}</div>
      <div data-nvp="dm"><p class="nota">Com quem?</p><div class="ops">${outros.map(u => `<button class="li" data-nv-dm="${E(u.id)}">${UI.avatar(u)}<span><b>${E(u.cod)}</b><small>${E(u.papel === "mestre" ? "MESTRE" : u.nome)}</small></span></button>`).join("") || '<p class="nota">Ninguém para conversar ainda.</p>'}</div></div>
      <div data-nvp="equipe" hidden><label class="f"><span>Nome do grupo</span><input class="in" id="fGNome" maxlength="40" placeholder="ex.: Plano B"></label><p class="nota">Participantes</p><div class="ops">${ck(outros, "gm")}</div><button class="btn acc" data-nv-criag>CRIAR GRUPO</button></div>
      ${mestre() ? `<div data-nvp="npc" hidden>${npcs.length ? `<label class="f"><span>NPC</span><select class="in" id="fNpc">${npcs.map(n => `<option value="${E(n.id)}">${E(n.nome)}</option>`).join("")}</select></label><p class="nota">Para quem? (um ou vários)</p><div class="ops">${ck(ops, "nm")}</div><button class="btn acc" data-nv-crian>ABRIR CONVERSA</button>` : '<p class="nota">Crie um contato NPC no PERFIL primeiro.</p>'}</div>` : ""}`);
    $("#folha").onclick = e => {
      const s = e.target.closest("[data-nv]"); if (s) { $$("[data-nv]").forEach(b => b.classList.toggle("on", b === s)); $$("[data-nvp]").forEach(p => p.hidden = p.dataset.nvp !== s.dataset.nv); return; }
      const d = e.target.closest("[data-nv-dm]"); if (d) {
        const par = [me.id, d.dataset.nvDm].sort();
        let c = DB.list("convs").find(x => x.tipo === "dm" && (x.membros || []).slice().sort().join() === par.join());
        if (!c) c = DB.put("convs", { tipo: "dm", membros: par, criada: Date.now(), ult: Date.now() });
        UI.fechaFolha(); return abreConv(c.id);
      }
      if (e.target.closest("[data-nv-criag]")) {
        const nome = $("#fGNome").value.trim(), ids = $$('input[name="gm"]:checked').map(i => i.value);
        if (!nome) { UI.toast("DÊ UM NOME AO GRUPO", true); return; }
        if (!ids.length) { UI.toast("ESCOLHA OS PARTICIPANTES", true); return; }
        const c = DB.put("convs", { tipo: "equipe", nome, membros: [me.id, ...ids], criador: me.id, criada: Date.now(), ult: Date.now() });
        UI.fechaFolha(); return abreConv(c.id);
      }
      if (e.target.closest("[data-nv-crian]")) {
        const npc = $("#fNpc").value, ids = $$('input[name="nm"]:checked').map(i => i.value);
        if (!ids.length) { UI.toast("ESCOLHA PARA QUEM", true); return; }
        const chave = ids.slice().sort().join();
        let c = DB.list("convs").find(x => x.tipo === "npc" && x.npc === npc && (x.membros || []).slice().sort().join() === chave);
        if (!c) c = DB.put("convs", { tipo: "npc", npc, membros: ids, criada: Date.now(), ult: Date.now() });
        falarComo = npc; UI.fechaFolha(); return abreConv(c.id);
      }
    };
  }
  function opcoes() {
    const c = DB.get("convs", aberta); if (!c) return;
    const outros = DB.list("users").filter(u => !(c.membros || []).includes(u.id));
    UI.folha("OPÇÕES DA CONVERSA", `${c.tipo === "equipe" ? `<label class="f"><span>Nome</span><input class="in" id="fCNome" value="${E(c.nome)}" maxlength="40"></label>${outros.length ? `<p class="nota">Adicionar participantes</p><div class="ops">${outros.map(u => `<label class="ck-op"><input type="checkbox" name="am" value="${E(u.id)}">${UI.avatar(u, "p")}<span>${E(u.cod)}</span></label>`).join("")}</div>` : ""}` : ""}`,
      `<button class="btn danger" data-cv-del>APAGAR CONVERSA</button>${c.tipo === "equipe" ? '<button class="btn acc" data-cv-ok>SALVAR</button>' : ""}`);
    $("#folha").onclick = async e => {
      if (e.target.closest("[data-cv-ok]")) { const add = $$('input[name="am"]:checked').map(i => i.value); DB.patch("convs", c.id, { nome: $("#fCNome").value.trim() || c.nome, membros: [...c.membros, ...add] }); UI.fechaFolha(); return; }
      if (e.target.closest("[data-cv-del]")) { if (!(await UI.pergunta("Apagar a conversa e todas as mensagens dela?", "APAGAR"))) return; msgsDe(c.id).forEach(m => DB.del("msgs", m.id)); DB.del("convs", c.id); aberta = null; UI.fechaFolha(); atualiza(); }
    };
  }
  function abreConv(id) { const mudou = aberta !== id; aberta = id; const c = DB.get("convs", id); falarComo = c && c.tipo === "npc" ? c.npc : ""; desenhaLista(); desenhaConv(); if (mudou) UI.anima($(".ch-conv", raiz), "entra"); }

  // ---------- eventos ----------
  document.addEventListener("click", async e => {
    if (APP.vista !== "chat") return;
    const t = e.target;
    const a = t.closest("[data-ch-abre]"); if (a) return abreConv(a.dataset.chAbre);
    if (t.closest("[data-ch-nova]")) return nova();
    if (t.closest("[data-ch-volta]")) { aberta = null; desenhaLista(); desenhaConv(); UI.anima($(".ch-lista", raiz), "volta"); return; }
    if (t.closest("[data-ch-envia]")) return envia();
    if (t.closest("[data-ch-anexo]")) return anexo();
    if (t.closest("[data-ch-figs]")) return FIG.painel(img => envia({ fig: img, txt: "" }));
    const fg = t.closest("[data-ch-fig]"); if (fg) { const m = DB.get("msgs", fg.dataset.chFig); if (m) FIG.ver(m.fig, m.de === eu().id); return; }
    if (t.closest("[data-ch-cfg]")) return opcoes();
    const im = t.closest("[data-ch-img]"); if (im) { const m = DB.get("msgs", im.dataset.chImg); if (m) UI.folha("FOTO", `<img class="foto-g" src="${E(m.img)}" alt="">`, "", { larga: true }); return; }
    const cp = t.closest("[data-ch-copia]"); if (cp) {
      const m = DB.get("msgs", cp.dataset.chCopia); if (!m) return;
      try { await navigator.clipboard.writeText(m.item.cod); UI.toast("CÓDIGO COPIADO // COLE EM ⇩ RECEBER NA FICHA"); }
      catch (er) { UI.folha("CÓDIGO DO ITEM", `<textarea class="in" rows="4" readonly>${E(m.item.cod)}</textarea><p class="nota">Selecione e copie.</p>`); }
    }
  });
  document.addEventListener("change", e => { if (e.target.id === "chComo") falarComo = e.target.value; });
  document.addEventListener("input", e => { if (e.target.id === "chTxt") { ajustaAltura(e.target); if (e.target.dataset.conv) rascunhos[e.target.dataset.conv] = e.target.value; } });
  document.addEventListener("keydown", e => {
    if (e.target.id === "chTxt" && e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer:coarse)").matches) { e.preventDefault(); envia(); }
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && APP.vista === "chat" && aberta) marcaLido(aberta); });

  // mensagens novas: redesenha e avisa quando é de outra conversa
  let vistas = new Set(DB.list("msgs").map(m => m.id));
  DB.on("msgs", () => {
    const me = eu(); if (!me) return;
    const novas = DB.list("msgs").filter(m => !vistas.has(m.id));
    vistas = new Set(DB.list("msgs").map(m => m.id));
    novas.filter(m => m.de !== me.id).forEach(m => {
      const c = DB.get("convs", m.conv); if (!c || !(participa(c, me.id) || mestre())) return;
      if (APP.vista === "chat" && aberta === m.conv && document.visibilityState === "visible") return;
      if (!participa(c, me.id) && mestre()) return;   // o mestre não recebe aviso das conversas alheias
      const quem = m.npc ? (DB.get("npcs", m.npc) || {}).nome : nomeUser(m.de);
      const resumo = m.item ? "[ITEM]" : m.fig ? "[FIGURINHA]" : m.img ? "[FOTO]" : m.txt.slice(0, 80);
      UI.toast(m.transm ? `▲ TRANSMISSÃO // ${quem}` : `${quem}: ${resumo.slice(0, 60)}`);
      if (window.CFG) CFG.aviso(m, quem, resumo);   // som e notificação do aparelho, conforme as configurações
    });
    if (APP.vista === "chat") atualiza(); else contaBadge();
  });
  ["convs", "lidos", "npcs", "users"].forEach(c => DB.on(c, () => { if (APP.vista === "chat") atualiza(); else contaBadge(); }));

  APP.VIEWS.chat = { abre, atualiza };
  return { contaBadge, abreConv };
})();
