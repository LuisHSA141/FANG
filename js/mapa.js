"use strict";
// =====================================================================
// FANG // MAPA (grid hexagonal controlado pelo mestre)
// mapa/cfg: { id: "cfg", img, cols, rows, grupo: "c_r" | "", grupoNota }
// hex:      { id: "c_r", sec: bool, tipo: "" | "colonia" | "missao" | "perigo" | "poi", nome, desc, reg }
// É o mapa do mundo: todos veem tudo. Só um marcador secreto (sec) fica escondido dos jogadores.
// =====================================================================
const MAPA = (() => {
  const R = 30, SQ = Math.sqrt(3);                 // raio do hexágono (unidades do mapa)
  const TIPOS_BASE = { colonia: ["COLÔNIA", "#e8e1cf"], missao: ["MISSÃO", "#f2a93b"], perigo: ["PERIGO", "#e0564b"], poi: ["PONTO DE INTERESSE", "#7fb6e0"] };
  // cores dos marcadores podem ser trocadas pelo mestre (cfg.cores)
  const corTipo = k => ((cfg().cores || {})[k]) || TIPOS_BASE[k][1];
  const TIPOS = new Proxy({}, { get: (_, k) => TIPOS_BASE[k] ? [TIPOS_BASE[k][0], corTipo(k)] : undefined, ownKeys: () => Object.keys(TIPOS_BASE), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  // TERRITÓRIOS: regiões pintadas no mapa (colônias, facções, zonas). regioes: { id, nome, cor }
  const PALETA = ["#c96f53", "#5f9fd1", "#8fbf6a", "#d4b04c", "#a77fd6", "#4fb3a9", "#d16f9b", "#b8b8b8"];
  const regioes = () => DB.list("regioes").sort((a, b) => a.nome.localeCompare(b.nome));
  const regOf = id => id ? DB.get("regioes", id) : null;
  function novaRegiao(nome, cor) { const usadas = new Set(regioes().map(r => r.cor)); return DB.put("regioes", { nome: nome || "TERRITÓRIO", cor: cor || PALETA.find(c => !usadas.has(c)) || PALETA[regioes().length % PALETA.length] }); }
  let raiz = null, svg = null, modo = "ver", vb = null, cfgCache = null, pincel = "", pegar = false;
  const eu = () => APP.eu(), mestre = () => APP.ehMestre();
  // sem imagem enviada pelo mestre, o FANG usa o mapa padrão de 2146 (img/mapa-2146.svg), e as linhas seguem a proporção dele
  const MAPA_PADRAO = "img/mapa-2146.svg", PADRAO_AR = 1370 / 630;
  const COLS_PADRAO = 80, GRADE_V = 3;            // colunas de hexágonos do mapa padrão (era 36, depois 64)
  const linhasAuto = cols => Math.max(6, Math.round((R * SQ * (cols + .5) / PADRAO_AR - 2 * R) / (1.5 * R)) + 1);
  const cfg = () => {
    const g = Object.assign({ id: "cfg", img: "", cols: COLS_PADRAO, rows: 19, grupo: "", grupoNota: "" }, DB.get("mapa", "cfg") || {});
    if (!g.img) g.rows = linhasAuto(g.cols);
    return g;
  };
  const centro = (c, r) => [R * SQ * (c + .5 * (r & 1)) + R * SQ / 2, R * 1.5 * r + R];
  const tamanho = g => [R * SQ * (g.cols + .5), R * 1.5 * (g.rows - 1) + 2 * R];
  const pontos = (c, r) => { const [x, y] = centro(c, r); return [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 180 * (60 * i - 30); return (x + R * Math.cos(a)).toFixed(1) + "," + (y + R * Math.sin(a)).toFixed(1); }).join(" "); };
  const hexOf = id => Object.assign({ sec: false }, DB.get("hex", id) || { id, tipo: "", nome: "", desc: "" });   // sec sempre presente: o jogador só recebe sec == false

  function icone(tipo, x, y) {
    const cor = (TIPOS[tipo] || [, "#ccc"])[1], s = R * .42;
    if (tipo === "colonia") return `<g class="mk" transform="translate(${x},${y})"><rect x="${-s}" y="${-s * .7}" width="${s * 2}" height="${s * 1.4}" fill="${cor}"/><rect x="${-s * .45}" y="${-s * 1.15}" width="${s * .9}" height="${s * .5}" fill="${cor}"/></g>`;
    if (tipo === "missao") return `<g class="mk" transform="translate(${x},${y})"><path d="M0 ${-s * 1.2}L${s * 1.2} 0L0 ${s * 1.2}L${-s * 1.2} 0Z" fill="none" stroke="${cor}" stroke-width="4"/><circle r="${s * .35}" fill="${cor}"/></g>`;
    if (tipo === "perigo") return `<g class="mk" transform="translate(${x},${y})"><path d="M0 ${-s * 1.2}L${s * 1.2} ${s}L${-s * 1.2} ${s}Z" fill="${cor}"/><rect x="-2" y="${-s * .4}" width="4" height="${s * .8}" fill="#15171a"/></g>`;
    return `<g class="mk" transform="translate(${x},${y})"><circle r="${s * .8}" fill="none" stroke="${cor}" stroke-width="4"/><circle r="${s * .25}" fill="${cor}"/></g>`;
  }

  const SEMENTE_2146 = {"regs":[{"k":"Laurentia","nome":"Laurentia","cor":"#7fc8ff"},{"k":"Colapso","nome":"Zona de Colapso","cor":"#e0564b"},{"k":"Azania","nome":"Azania","cor":"#ffc46b"},{"k":"Ruthenia","nome":"Ruthenia","cor":"#e0e6e4"},{"k":"Caligo","nome":"Caligo","cor":"#b48cff"},{"k":"Platina","nome":"Platina","cor":"#7be38f"},{"k":"Kuroshio","nome":"Kuroshio","cor":"#ff8fb1"},{"k":"Erythra","nome":"Erythra","cor":"#5fe0d0"},{"k":"Tethys","nome":"Tethys","cor":"#9fb7ff"}],"terr":{"4_1":"Colapso","4_2":"Colapso","5_2":"Colapso","6_2":"Laurentia","7_2":"Laurentia","21_2":"Ruthenia","22_2":"Ruthenia","23_2":"Ruthenia","24_2":"Ruthenia","4_3":"Colapso","5_3":"Laurentia","6_3":"Laurentia","7_3":"Laurentia","8_3":"Laurentia","20_3":"Ruthenia","21_3":"Ruthenia","22_3":"Ruthenia","23_3":"Ruthenia","24_3":"Ruthenia","6_4":"Laurentia","7_4":"Laurentia","8_4":"Laurentia","9_4":"Laurentia","10_4":"Laurentia","16_4":"Tethys","17_4":"Tethys","18_4":"Tethys","19_4":"Tethys","23_4":"Ruthenia","33_4":"Kuroshio","34_4":"Kuroshio","6_5":"Laurentia","7_5":"Laurentia","8_5":"Laurentia","9_5":"Laurentia","16_5":"Tethys","17_5":"Tethys","18_5":"Tethys","19_5":"Tethys","20_5":"Tethys","26_5":"Colapso","27_5":"Colapso","30_5":"Kuroshio","31_5":"Kuroshio","32_5":"Kuroshio","33_5":"Kuroshio","7_6":"Laurentia","8_6":"Laurentia","26_6":"Colapso","27_6":"Colapso","30_6":"Kuroshio","31_6":"Kuroshio","32_6":"Kuroshio","33_6":"Kuroshio","7_7":"Laurentia","18_7":"Azania","23_7":"Erythra","24_7":"Erythra","26_7":"Erythra","31_7":"Kuroshio","32_7":"Kuroshio","18_8":"Azania","19_8":"Azania","20_8":"Azania","23_8":"Erythra","24_8":"Erythra","25_8":"Erythra","26_8":"Erythra","27_8":"Erythra","18_9":"Azania","19_9":"Azania","20_9":"Azania","1_10":"Caligo","2_10":"Caligo","3_10":"Caligo","4_10":"Caligo","13_10":"Platina","16_10":"Colapso","17_10":"Colapso","19_10":"Azania","20_10":"Azania","21_10":"Azania","1_11":"Caligo","2_11":"Caligo","3_11":"Caligo","4_11":"Caligo","12_11":"Platina","13_11":"Platina","14_11":"Platina","15_11":"Colapso","16_11":"Colapso","19_11":"Azania","20_11":"Azania","1_12":"Caligo","2_12":"Caligo","3_12":"Caligo","4_12":"Caligo","12_12":"Platina","13_12":"Platina","14_12":"Platina","16_12":"Colapso","20_12":"Azania","21_12":"Azania","2_13":"Caligo","3_13":"Caligo","12_13":"Platina","13_13":"Platina","19_13":"Azania","20_13":"Azania","12_14":"Platina","13_14":"Platina","31_16":"Colapso","32_16":"Colapso","31_17":"Colapso","32_17":"Colapso"},"marcas":[{"id":"4_2","tipo":"perigo","nome":"Pilar do Yukon","desc":"Pilar e Zona de Colapso em volta. Área letal: ninguém entra."},{"id":"26_5","tipo":"perigo","nome":"Pilar do Tibete","desc":"Pilar e Zona de Colapso em volta. Área letal: ninguém entra."},{"id":"16_11","tipo":"perigo","nome":"Pilar do Atlântico Sul","desc":"Pilar e Zona de Colapso em volta. Área letal: ninguém entra."},{"id":"31_17","tipo":"perigo","nome":"Pilar Austral","desc":"Pilar e Zona de Colapso em volta. Área letal: ninguém entra."},{"id":"22_3","tipo":"colonia","nome":"Ruthenia","desc":"Colônia nômade terrestre. Moscou faz parte dela."},{"id":"7_5","tipo":"colonia","nome":"Laurentia","desc":"Colônia nômade aérea e terrestre."},{"id":"18_5","tipo":"colonia","nome":"Tethys","desc":"Colônia nômade marítima, no Mediterrâneo que está secando."},{"id":"33_6","tipo":"colonia","nome":"Kuroshio","desc":"Colônia nômade marítima."},{"id":"25_8","tipo":"colonia","nome":"Erythra","desc":"Colônia nômade marítima."},{"id":"19_9","tipo":"colonia","nome":"Azania","desc":"Colônia nômade terrestre."},{"id":"12_13","tipo":"colonia","nome":"Platina","desc":"Colônia nômade terrestre."},{"id":"20_3","tipo":"perigo","nome":"Pripyat","desc":"Anomalia ativa desde antes da Queda."},{"id":"3_12","tipo":"poi","nome":"Caligo","desc":"Arquipélago dos Animas, fora do sistema nômade."},{"id":"12_9","tipo":"poi","nome":"Mar Amazônico","desc":"Bacia amazônica alagada, cercada pela maior Zona Verde do planeta."}]};
  // marca colônias, Pilares, Zonas de Colapso e pontos de 2146 (o mestre pode editar ou apagar cada um depois)
  function semeia(forcar) {
    if (!forcar && (DB.get("mapa", "semente") || DB.list("hex").length || regioes().length)) return false;
    const ids = {};
    SEMENTE_2146.regs.forEach(r => { const ja = regioes().find(x => x.nome.toLowerCase() === r.nome.toLowerCase()); ids[r.k] = (ja || DB.put("regioes", { nome: r.nome, cor: r.cor })).id; });
    const muda = {};
    Object.entries(SEMENTE_2146.terr).forEach(([id, k]) => { const h = muda[id] || { id, tipo: "", nome: "", desc: "" }; h.reg = ids[k]; muda[id] = h; });
    SEMENTE_2146.marcas.forEach(m => { const h = muda[m.id] || { id: m.id, tipo: "", nome: "", desc: "" }; h.tipo = m.tipo; h.nome = m.nome; if (!h.desc) h.desc = m.desc; muda[m.id] = h; });
    // a semente foi feita na grade de 36 colunas: converte para a grade atual
    const g = cfg(), conv = converte(Object.values(muda), { cols: 36, rows: linhasAuto(36) }, g).recs;
    conv.forEach(n => { const h = hexOf(n.id); if (n.reg) h.reg = n.reg; if (n.tipo) { h.tipo = n.tipo; h.nome = n.nome; if (!h.desc) h.desc = n.desc; } DB.put("hex", h); });
    DB.put("mapa", { id: "semente", v: 1 });
    return true;
  }
  // ---------- troca de grade: leva marcadores, territórios e o grupo para as casas novas ----------
  // casa mais próxima de um ponto (x, y) na grade G
  function casaEm(G, x, y) {
    const r0 = Math.round((y - R) / (1.5 * R)); let best = null, bd = Infinity;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= G.rows) continue;
      const c0 = Math.round((x - R * SQ / 2) / (R * SQ) - .5 * (r & 1));
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (c < 0 || c >= G.cols) continue;
        const [cx, cy] = centro(c, r), d = (cx - x) ** 2 + (cy - y) ** 2;
        if (d < bd) { bd = d; best = c + "_" + r; }
      }
    }
    return best;
  }
  // converte casas da grade A para a grade B (a imagem é a mesma, esticada nas duas)
  function converte(recs, A, B, grupo) {
    const [WA, HA] = tamanho(A), [WB, HB] = tamanho(B), velho = {}; recs.forEach(h => velho[h.id] = h);
    const paraB = id => { const [c, r] = id.split("_").map(Number), [x, y] = centro(c, r); return casaEm(B, x * WB / WA, y * HB / HA); };
    const novo = {}, pega = id => novo[id] || (novo[id] = { id, sec: false, tipo: "", nome: "", desc: "" });
    // território: cada casa nova herda o da casa antiga que fica embaixo do centro dela
    for (let r = 0; r < B.rows; r++) for (let c = 0; c < B.cols; c++) {
      const [x, y] = centro(c, r), o = casaEm(A, x * WA / WB, y * HA / HB), h = o && velho[o];
      if (h && h.reg) pega(c + "_" + r).reg = h.reg;
    }
    // marcadores: vão para a casa nova mais perto do centro da antiga
    recs.forEach(h => { if (!h.tipo && !h.nome && !h.desc) return; const id = paraB(h.id); if (!id) return; Object.assign(pega(id), { tipo: h.tipo || "", nome: h.nome || "", desc: h.desc || "", sec: !!h.sec }); });
    return { recs: Object.values(novo), grupo: grupo ? paraB(grupo) || "" : "" };
  }
  // a grade em que as casas salvas foram marcadas fica em mapa/grade; se a grade mudou, converte tudo
  function sincGrade() {
    const st = DB.get("mapa", "cfg");
    let gr = DB.get("mapa", "grade");
    if (!gr) { const c = (st && st.cols) || 36; gr = { id: "grade", cols: c, rows: st && st.img ? st.rows : linhasAuto(c) }; }
    // primeira vez com a grade nova: mapas com menos colunas que o padrão passam para o padrão
    if (st && (st.v || 0) < GRADE_V) {
      if ((st.cols || 36) < COLS_PADRAO) { const H0 = R * 1.5 * ((st.rows || 19) - 1) + 2 * R, k = (COLS_PADRAO + .5) / ((st.cols || 36) + .5); st.cols = COLS_PADRAO; if (st.img) st.rows = Math.max(6, Math.min(70, Math.round((H0 * k - 2 * R) / (1.5 * R)) + 1)); }
      st.v = GRADE_V; DB.put("mapa", st);
    }
    const g = cfg();
    if (gr.cols !== g.cols || gr.rows !== g.rows) {
      const velhos = DB.list("hex"), r = converte(velhos, gr, g, g.grupo);
      velhos.forEach(h => DB.del("hex", h.id)); r.recs.forEach(h => DB.put("hex", h));
      if (g.grupo) { const c = DB.get("mapa", "cfg") || { id: "cfg" }; c.grupo = r.grupo; DB.put("mapa", c); }
    }
    DB.put("mapa", { id: "grade", cols: g.cols, rows: g.rows });
  }
  function abre(v) {
    if (mestre()) DB.quando(["hex", "regioes", "mapa"], () => { sincGrade(); semeia(false); });   // na nuvem, espera os dados chegarem antes de mexer
    raiz = v; const g = cfg(); cfgCache = g;
    const [W, H] = tamanho(g);
    if (!vb) vb = { x: 0, y: 0, w: W, h: H };
    v.innerHTML = `<div class="mapa">
      ${mestre() ? `<div class="mp-ferr" role="toolbar">${[["ver", "VER"], ["marcar", "MARCAR"], ["pintar", "PINTAR"], ["grupo", "GRUPO"]].map(([k, n]) => `<button class="chip${modo === k ? " on" : ""}" data-mp-modo="${k}">${n}</button>`).join("")}<button class="chip" data-mp-cfg>CONFIG</button></div><div class="mp-pinc" id="mpPinc"${modo === "pintar" ? "" : " hidden"}></div>` : ""}
      <div class="mp-area" id="mpArea"><svg id="mpSvg" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="mp-zoom"><button class="ico" data-mp-z="1.25" aria-label="Aproximar">+</button><button class="ico" data-mp-z="0.8" aria-label="Afastar">−</button><button class="ico" data-mp-z="0" aria-label="Enquadrar">⌖</button></div>
        <div class="mp-leg" id="mpLeg"></div>
      </div>
      <p class="nota mp-dica">${mestre() ? dicaModo() : "Toque num lugar marcado para ver o que se sabe dele."}</p>
    </div>`;
    svg = $("#mpSvg", v); desenha(); liga(); barraPincel();
  }
  const dicaModo = () => ({ ver: "Toque numa casa para ver ou editar.", marcar: "Toque numa casa para marcar colônia, missão, perigo ou ponto de interesse.", grupo: "Toque na casa onde o grupo está agora.", pintar: "Escolha um território e toque ou arraste para pintar. PEGAR COR copia o território de uma casa já pintada." })[modo];
  // barra do pincel (modo PINTAR): territórios, borracha, conta-gotas e gerenciar
  function barraPincel() {
    const b = raiz && $("#mpPinc", raiz); if (!b) return;
    b.hidden = modo !== "pintar";
    if (pincel && pincel !== "x" && !regOf(pincel)) pincel = "";
    if (!pincel && regioes().length) pincel = regioes()[0].id;
    b.innerHTML = regioes().map(r => `<button class="chip reg${pincel === r.id ? " on" : ""}" data-pinc="${E(r.id)}" style="--rc:${E(r.cor)}"><i></i>${E(r.nome)}</button>`).join("")
      + `<button class="chip${pincel === "x" ? " on" : ""}" data-pinc="x">BORRACHA</button><button class="chip${pegar ? " on" : ""}" data-pegar>PEGAR COR</button><button class="chip" data-reg-nova>+ TERRITÓRIO</button><button class="chip" data-regs>CORES E NOMES</button>`;
  }
  function legenda() {
    const l = raiz && $("#mpLeg", raiz); if (!l) return;
    const visRegs = new Set(DB.list("hex").filter(h => h.reg).map(h => h.reg));
    l.innerHTML = Object.keys(TIPOS_BASE).map(k => `<span><i style="background:${E(corTipo(k))}"></i>${TIPOS_BASE[k][0]}</span>`).join("") + `<span><i class="gp"></i>GRUPO</span>`
      + regioes().filter(r => visRegs.has(r.id)).map(r => `<span><i class="rg" style="--rc:${E(r.cor)}"></i>${E(r.nome)}</span>`).join("");
  }

  function desenha() {
    if (!svg) return;
    const g = cfg(); cfgCache = g;
    const [W, H] = tamanho(g), cel = {}; DB.list("hex").forEach(h => cel[h.id] = h);
    let polys = "", marcas = "", rotulos = "";
    const k = Math.min(2, Math.max(1, g.cols / 36));   // com mais casas, marcadores e nomes crescem para continuar legíveis
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const id = c + "_" + r, h = cel[id], p = pontos(c, r), [x, y] = centro(c, r);
      const ve = h && h.tipo && (!h.sec || mestre());   // marcador secreto: só o mestre vê
      const rg = h && h.reg ? regOf(h.reg) : null;
      polys += `<polygon points="${p}" class="hx vis${ve ? " t-" + h.tipo : ""}${rg ? " rg" : ""}" data-hx="${id}"${rg ? ` style="--rc:${E(rg.cor)}"` : ""}/>`;
      if (ve) { marcas += `<g${h.sec ? ' class="mk-sec"' : ""} transform="translate(${x},${y}) scale(${k}) translate(${-x},${-y})">${icone(h.tipo, x, y)}</g>`; if (h.nome) rotulos += `<text x="${x}" y="${y + R * (.6 + .45 * k)}" style="font-size:${((h.tipo === "colonia" ? 17 : 14) * k).toFixed(1)}px;stroke-width:${(4 * k).toFixed(1)}px" class="mp-rot${h.tipo === "colonia" ? " col" : ""}${h.sec ? " sec" : ""}" text-anchor="middle">${E(h.nome)}</text>`; }
    }
    let ping = "";
    if (g.grupo) { const [c, r] = g.grupo.split("_").map(Number); if (c < g.cols && r < g.rows) { const [x, y] = centro(c, r); ping = `<g class="ping" transform="translate(${x},${y})"><circle r="${R * .9}" class="pg-o"/><circle r="${R * .9}" class="pg-o d2"/><circle r="${R * .32}" class="pg-c"/></g>`; } }
    svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    svg.innerHTML = `<rect x="0" y="0" width="${W}" height="${H}" class="mp-mar"/>
      <image href="${E(g.img || MAPA_PADRAO)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>
      <g class="hxs">${polys}</g><g>${marcas}</g><g>${rotulos}</g>${ping}`;
    legenda();
  }

  // ---------- pan, zoom e pintura ----------
  function paraMapa(ev) { const r = svg.getBoundingClientRect(); return [vb.x + (ev.clientX - r.left) / r.width * vb.w, vb.y + (ev.clientY - r.top) / r.height * vb.h]; }
  function zoom(f, cx, cy) {
    const g = cfgCache || cfg(), [W, H] = tamanho(g);
    if (!f) { vb = { x: 0, y: 0, w: W, h: H }; svg.setAttribute("viewBox", `0 0 ${W} ${H}`); return; }
    if (cx == null) { cx = vb.x + vb.w / 2; cy = vb.y + vb.h / 2; }
    const nw = Math.max(R * 6, Math.min(W * 1.5, vb.w / f)), k = nw / vb.w;
    vb = { x: cx - (cx - vb.x) * k, y: cy - (cy - vb.y) * k, w: nw, h: vb.h * k };
    svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  }
  function liga() {
    const toques = new Map(); let arr = null, pinca = null, pintados = null;
    svg.addEventListener("pointerdown", e => {
      svg.setPointerCapture(e.pointerId); toques.set(e.pointerId, [e.clientX, e.clientY]);
      if (toques.size === 2) { const [a, b] = [...toques.values()]; pinca = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), w: vb.w }; arr = null; pintados = null; return; }
      const pinta = mestre() && modo === "pintar" && (pincel || pegar);
      if (pinta) { pintados = new Map(); pintaEm(e, pintados); }
      arr = { x: e.clientX, y: e.clientY, vb: { ...vb }, mexeu: false, pinta };
    });
    svg.addEventListener("pointermove", e => {
      if (toques.has(e.pointerId)) toques.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinca && toques.size === 2) { const [a, b] = [...toques.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); const m = paraMapa({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }); zoom(vb.w / (pinca.w * pinca.d / d), m[0], m[1]); return; }
      if (!arr) return;
      if (arr.pinta) { pintaEm(e, pintados); return; }
      const dx = e.clientX - arr.x, dy = e.clientY - arr.y; if (Math.abs(dx) + Math.abs(dy) > 5) arr.mexeu = true;
      if (!arr.mexeu) return;
      const r = svg.getBoundingClientRect();
      vb.x = arr.vb.x - dx / r.width * vb.w; vb.y = arr.vb.y - dy / r.height * vb.h;
      svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    });
    const fim = e => {
      toques.delete(e.pointerId); if (toques.size < 2) pinca = null;
      if (pintados && pintados.size) pintados.forEach((val, id) => {
        const h = hexOf(id);
        const reg = val === "x" ? "" : val; if ((h.reg || "") === reg) return; h.reg = reg; if (!reg && !h.tipo && !h.nome && !h.desc) DB.del("hex", id); else DB.put("hex", h);
      });
      const a = arr; arr = null; const p = pintados; pintados = null;
      if (a && !a.mexeu && !a.pinta && e.type === "pointerup") toque(e);
      if (p) desenha();
    };
    svg.addEventListener("pointerup", fim); svg.addEventListener("pointercancel", fim);
    svg.addEventListener("wheel", e => { e.preventDefault(); const m = paraMapa(e); zoom(Math.exp(-e.deltaY * .0015), m[0], m[1]); }, { passive: false });
  }
  function hxSob(e) { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest && el.closest("[data-hx]") ? el.closest("[data-hx]").dataset.hx : null; }
  function pintaEm(e, mapa) {
    const id = hxSob(e); if (!id || mapa.has(id)) return;
    {
      if (pegar) { const h = hexOf(id); pegar = false; if (h.reg && regOf(h.reg)) { pincel = h.reg; UI.toast(`PINCEL: ${regOf(h.reg).nome.toUpperCase()}`); } else UI.toast("ESSA CASA NÃO TEM TERRITÓRIO", true); barraPincel(); return; }
      mapa.set(id, pincel);
      const el = svg.querySelector(`[data-hx="${id}"]`), rg = pincel !== "x" && regOf(pincel);
      if (el) { el.classList.toggle("rg", !!rg); if (rg) el.style.setProperty("--rc", rg.cor); else el.style.removeProperty("--rc"); }
    }
  }
  function toque(e) {
    const id = hxSob(e); if (!id) return;
    const h = hexOf(id);
    if (mestre()) {
      if (modo === "grupo") { const g = cfg(); g.grupo = g.grupo === id ? "" : id; DB.put("mapa", g); UI.toast(g.grupo ? "GRUPO MARCADO NO MAPA" : "MARCADOR DO GRUPO REMOVIDO"); return; }
      return editaCasa(h);
    }
    if (h.sec) h.tipo = h.nome = h.desc = "";   // o jogador não sabe do marcador secreto
    const g = cfg(), aqui = g.grupo === id;
    const rg = regOf(h.reg);
    if (!h.tipo && !h.nome && !h.desc && !aqui && !rg) return;
    UI.folha(h.nome || (rg ? rg.nome : (TIPOS[h.tipo] || ["ÁREA"])[0]), `${rg ? `<p class="mp-tag" style="--c:${E(rg.cor)}">TERRITÓRIO // ${E(rg.nome)}</p>` : ""}${h.tipo ? `<p class="mp-tag" style="--c:${TIPOS[h.tipo][1]}">${TIPOS[h.tipo][0]}</p>` : ""}${aqui ? `<p class="mp-tag gp">O GRUPO ESTÁ AQUI${g.grupoNota ? " // " + E(g.grupoNota) : ""}</p>` : ""}${h.desc ? `<p class="txt">${E(h.desc).replace(/\n/g, "<br>")}</p>` : '<p class="nota">Sem informações.</p>'}`);
  }
  function editaCasa(h) {
    const g = cfg();
    UI.folha(`CASA ${h.id.replace("_", " · ")}`, `
            <label class="f"><span>Marcador</span><select class="in" id="fHxTipo"><option value="">Nenhum</option>${Object.entries(TIPOS).map(([k, [n]]) => `<option value="${k}"${h.tipo === k ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="f"><span>Nome</span><input class="in" id="fHxNome" value="${E(h.nome || "")}" maxlength="40" placeholder="ex.: Ruthenia"></label>
      <label class="f"><span>Território desta casa</span><select class="in" id="fHxReg"><option value="">Nenhum</option>${regioes().map(r => `<option value="${E(r.id)}"${h.reg === r.id ? " selected" : ""}>${E(r.nome)}</option>`).join("")}<option value="+">+ Novo território com o nome deste lugar</option></select></label>
      <p class="nota">Uma colônia nova ganha um território com o nome e uma cor dela. Depois, em PINTAR, escolha o território (ou use PEGAR COR) e pinte as casas em volta.</p>
      <label class="f"><span>O que os jogadores sabem deste lugar</span><textarea class="in" id="fHxDesc" rows="4" maxlength="1500">${E(h.desc || "")}</textarea></label>
      <label class="ck-l"><input type="checkbox" id="fHxSec"${h.sec ? " checked" : ""}> Marcador secreto (só o mestre vê o marcador, o nome e a descrição)</label>
      <label class="ck-l"><input type="checkbox" id="fHxGrupo"${g.grupo === h.id ? " checked" : ""}> O grupo está aqui</label>
      <label class="f"><span>Nota sobre o grupo (opcional)</span><input class="in" id="fHxGNota" value="${E(g.grupoNota || "")}" maxlength="60" placeholder="ex.: acampados esperando extração"></label>`,
      `<button class="btn" data-hx-limpa>LIMPAR</button><button class="btn acc" data-hx-ok>SALVAR</button>`);
    $("#folha").onclick = e => {
      if (e.target.closest("[data-hx-limpa]")) { DB.del("hex", h.id); if (g.grupo === h.id) { g.grupo = ""; DB.put("mapa", g); } UI.fechaFolha(); return; }
      if (!e.target.closest("[data-hx-ok]")) return;
      const tipo = $("#fHxTipo").value, nome = $("#fHxNome").value.trim(), desc = $("#fHxDesc").value.trim();
      const sec = $("#fHxSec").checked;
      let reg = $("#fHxReg").value;
      if (reg === "+" || (!reg && !h.reg && tipo === "colonia" && nome)) reg = novaRegiao(nome || "TERRITÓRIO").id;
      DB.put("hex", { id: h.id, sec, tipo, nome, desc, reg });
      if (reg && tipo === "colonia") { pincel = reg; }
      const noG = $("#fHxGrupo").checked;
      if (noG || g.grupo === h.id || g.grupoNota !== $("#fHxGNota").value.trim()) { g.grupo = noG ? h.id : (g.grupo === h.id ? "" : g.grupo); g.grupoNota = $("#fHxGNota").value.trim(); DB.put("mapa", g); }
      UI.fechaFolha();
    };
  }
  // o servidor guarda cada registro com até ~1 MB: a imagem do mapa é reduzida até caber (com folga)
  function cabeNoServidor(d, max = 900000) {
    if (d.length <= max) return Promise.resolve(d);
    return new Promise(ok => {
      const im = new Image();
      im.onload = () => {
        let lado = Math.max(im.width, im.height), q = .8, out = d;
        const c = document.createElement("canvas"), x = c.getContext("2d");
        for (let i = 0; i < 10 && out.length > max; i++) {
          const k = lado / Math.max(im.width, im.height); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          x.drawImage(im, 0, 0, c.width, c.height);
          out = c.toDataURL("image/webp", q); if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/jpeg", q);
          if (q > .55) q -= .1; else lado *= .82;
        }
        ok(out.length <= max ? out : null);
      };
      im.onerror = () => ok(null); im.src = d;
    });
  }
  function config() {
    const g = cfg();
    UI.folha("CONFIGURAR MAPA", `
      <p class="nota">A imagem fica embaixo do grid. Ao trocar, as linhas são ajustadas à proporção da imagem.</p>
      <div class="menu"><button class="btn" data-mc-img>${g.img ? "TROCAR IMAGEM DO MAPA" : "TROCAR O MAPA PADRÃO (2146)"}</button>${g.img ? '<button class="btn" data-mc-semimg>VOLTAR AO MAPA PADRÃO</button>' : ""}<button class="btn" data-mc-semente>MARCAR PONTOS DE 2146</button></div>
      <label class="f"><span>Colunas de hexágonos (mais colunas = casas menores)</span><input class="in" id="fMcCols" type="number" min="8" max="90" value="${g.cols}"></label>
      <label class="f"><span>${g.img ? "Linhas" : "Linhas (automáticas com o mapa padrão)"}</span><input class="in" id="fMcRows" type="number" min="6" max="70" value="${g.rows}"></label>
      <p class="nota">Cores dos marcadores</p>
      <div class="cores-ed">${Object.keys(TIPOS_BASE).map(k => `<label><input type="color" data-mc-cor="${k}" value="${E(corTipo(k))}"><span>${TIPOS_BASE[k][0]}</span></label>`).join("")}</div>`,
      `<button class="btn acc" data-mc-ok>APLICAR</button>`);
    $("#folha").onclick = async e => {
      if (e.target.closest("[data-mc-img]")) {
        let d = await UI.pedeImagem(2400); if (!d) return;
        d = await cabeNoServidor(d); if (!d) { UI.toast("IMAGEM PESADA DEMAIS PARA O SERVIDOR", true); return; }
        const im = new Image(); im.onload = () => { const cols = Math.max(8, Math.min(90, +$("#fMcCols").value || g.cols)); const Wm = R * SQ * (cols + .5), Hm = Wm * im.height / im.width; g.img = d; g.cols = cols; g.rows = Math.max(6, Math.round((Hm - 2 * R) / (1.5 * R)) + 1); DB.put("mapa", g); vb = null; UI.fechaFolha(); abre(raiz); UI.toast("IMAGEM DO MAPA ATUALIZADA"); };
        im.src = d; return;
      }
      if (e.target.closest("[data-mc-semente]")) { semeia(true); vb = null; UI.fechaFolha(); abre(raiz); UI.toast("PONTOS DE 2146 MARCADOS"); return; }
      if (e.target.closest("[data-mc-semimg]")) { g.img = ""; DB.put("mapa", g); UI.fechaFolha(); return; }
      if (e.target.closest("[data-mc-ok]")) { g.cores = {}; $$("[data-mc-cor]").forEach(i => { if (i.value.toLowerCase() !== TIPOS_BASE[i.dataset.mcCor][1]) g.cores[i.dataset.mcCor] = i.value; }); g.cols = Math.max(8, Math.min(90, +$("#fMcCols").value || g.cols)); g.rows = Math.max(6, Math.min(70, +$("#fMcRows").value || g.rows)); DB.put("mapa", g); vb = null; UI.fechaFolha(); abre(raiz); }
    };
  }

  // gerenciar territórios: nome, cor, apagar
  function territorios() {
    const L = regioes(), uso = {}; DB.list("hex").forEach(h => { if (h.reg) uso[h.reg] = (uso[h.reg] || 0) + 1; });
    UI.folha("TERRITÓRIOS", `${L.length ? "" : '<p class="nota">Nenhum território ainda. Crie um aqui ou marque uma colônia no mapa.</p>'}
      <div class="regs-ed">${L.map(r => `<div class="reg-ed" data-reg-id="${E(r.id)}"><input type="color" value="${E(r.cor)}" data-reg-cor aria-label="Cor"><input class="in" value="${E(r.nome)}" maxlength="40" data-reg-nome aria-label="Nome"><small>${uso[r.id] || 0} casas</small><button class="ico" data-reg-del aria-label="Apagar">×</button></div>`).join("")}</div>`,
      `<button class="btn" data-reg-nova>+ TERRITÓRIO</button><button class="btn acc" data-reg-ok>SALVAR</button>`);
    $("#folha").onclick = async e => {
      if (e.target.closest("[data-reg-nova]")) { const r = novaRegiao("NOVO TERRITÓRIO"); pincel = r.id; return territorios(); }
      const d = e.target.closest("[data-reg-del]"); if (d) {
        const id = d.closest("[data-reg-id]").dataset.regId, r = regOf(id);
        if (!(await UI.pergunta(`Apagar o território ${r.nome}? As casas pintadas ficam sem território (marcadores e revelação continuam).`, "APAGAR"))) return territorios();
        DB.list("hex").filter(h => h.reg === id).forEach(h => { h.reg = ""; h.sec = !!h.sec; if (!h.tipo && !h.nome && !h.desc) DB.del("hex", h.id); else DB.put("hex", h); });
        DB.del("regioes", id); if (pincel === id) pincel = ""; return territorios();
      }
      if (e.target.closest("[data-reg-ok]")) { $$("[data-reg-id]").forEach(row => { const id = row.dataset.regId, nome = $("[data-reg-nome]", row).value.trim() || "TERRITÓRIO", cor = $("[data-reg-cor]", row).value; const r = regOf(id); if (r && (r.nome !== nome || r.cor !== cor)) DB.patch("regioes", id, { nome, cor }); }); UI.fechaFolha(); UI.toast("TERRITÓRIOS SALVOS"); }
    };
  }
  document.addEventListener("click", e => {
    if (APP.vista !== "mapa") return;
    const pc = e.target.closest("[data-pinc]"); if (pc) { pincel = pc.dataset.pinc; pegar = false; barraPincel(); return; }
    if (e.target.closest("[data-pegar]")) { pegar = !pegar; barraPincel(); if (pegar) UI.toast("TOQUE NUMA CASA PINTADA PARA PEGAR A COR"); return; }
    if (e.target.closest("#mpPinc [data-reg-nova]")) { const r = novaRegiao("NOVO TERRITÓRIO"); pincel = r.id; territorios(); return; }
    if (e.target.closest("[data-regs]")) return territorios();
    const m = e.target.closest("[data-mp-modo]"); if (m) { modo = m.dataset.mpModo; pegar = false; $$("[data-mp-modo]").forEach(b => b.classList.toggle("on", b === m)); const d = $(".mp-dica"); if (d) d.textContent = dicaModo(); barraPincel(); return; }
    if (e.target.closest("[data-mp-cfg]")) return config();
    const z = e.target.closest("[data-mp-z]"); if (z) return zoom(+z.dataset.mpZ);
  });
  let pend = 0; const redes = () => { if (APP.vista !== "mapa") return; cancelAnimationFrame(pend); pend = requestAnimationFrame(desenha); };
  DB.on("hex", redes); DB.on("mapa", redes); DB.on("regioes", () => { redes(); if (APP.vista === "mapa") barraPincel(); });
  APP.VIEWS.mapa = { abre, atualiza: () => desenha() };
  return {};
})();
