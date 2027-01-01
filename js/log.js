"use strict";
// =====================================================================
// FANG // LOG DO GRUPO (estilo Mother Base)
// membros: { id, nome, foto, desc, tipo: "pc" | "npc", user, notas: { med, tec, nav, com, int, log }, polo, status: "ativo" | "triagem", por, criado }
// polos:   { id, desc: { E..S: texto do que o Polo consegue nesse nível } }   (o mestre edita)
// Nota do Polo: cada Polo tem um limite de VAGAS que o mestre escolhe (padrão 5; polos/{id}.vagas).
// Soma as notas de quem está nele e divide pelas vagas (vaga vazia conta zero), arredondando para baixo.
// Com 5 vagas, um S sozinho dá E; para chegar a S o Polo precisa estar cheio de S. Efeito só narrativo.
// =====================================================================
const LOG = (() => {
  const POLOS = [["med", "Medicina"], ["tec", "Tecnologia"], ["nav", "Navegação"], ["com", "Combate"], ["int", "Inteligência"], ["log", "Logística"]];
  const NOTAS = ["E", "D", "C", "B", "A", "S"];
  const val = n => NOTAS.indexOf(n) + 1;            // E=1 .. S=6, sem nota = 0
  const DESC_PADRAO = {
    med: { E: "Curativos básicos. Ferimentos graves precisam de hospital.", C: "Estabiliza ferimentos graves e trata infecções comuns entre missões.", A: "Cirurgias de campo e recuperação acelerada da equipe.", S: "Centro médico de ponta: salva quem qualquer outro daria como perdido." },
    tec: { E: "Consertos improvisados e eletrônica simples.", C: "Mantém armas, veículos e o FANG em ordem; modificações simples.", A: "Fabrica peças e equipamentos sob medida.", S: "Engenharia de ponta: protótipos e tecnologia que ninguém mais tem." },
    nav: { E: "Mapas antigos e rotas conhecidas.", C: "Rotas seguras entre colônias e leitura do terreno em mudança.", A: "Chega a lugares que poucos alcançam, por terra, mar ou ar.", S: "Nenhum ponto do mapa está fora de alcance." },
    com: { E: "Defesa básica da base.", C: "Escolta e apoio armado treinados.", A: "Esquadrão de elite pronto para missões paralelas.", S: "Uma força temida por qualquer facção." },
    int: { E: "Boatos e informação de rua.", C: "Rede de contatos e informação confiável sobre alvos.", A: "Conhece os planos do inimigo antes do encontro.", S: "Nada acontece no mundo sem que o grupo saiba." },
    log: { E: "Suprimentos para poucos dias.", C: "Abastecimento estável de munição, comida e peças.", A: "Rotas próprias de suprimento e estoque farto.", S: "Logística de facção: o grupo sustenta operações longas em qualquer lugar." },
  };
  let raiz = null, filtro = "todos";
  const eu = () => APP.eu(), mestre = () => APP.ehMestre();
  const ativos = () => DB.list("membros").filter(m => m.status === "ativo");
  const triagem = () => DB.list("membros").filter(m => m.status === "triagem");
  const VAGAS_PADRAO = 5;
  const vagas = k => Math.max(1, Math.min(30, +((DB.get("polos", k) || {}).vagas) || VAGAS_PADRAO));
  const alocados = k => ativos().filter(m => m.polo === k);
  // pontuação bruta do Polo (0 a 6, com fração), usada no hexágono e na barra
  function brutoPolo(k) {
    const n = vagas(k), v = alocados(k).map(m => val((m.notas || {})[k])).filter(x => x > 0).sort((a, b) => b - a).slice(0, n);
    return v.reduce((a, b) => a + b, 0) / n;
  }
  function notaPolo(k) { const b = brutoPolo(k); return b <= 0 ? 0 : Math.max(1, Math.floor(b + 1e-9)); }
  const letra = v => v ? NOTAS[v - 1] : "—";
  function descPolo(k, v) {
    const d = Object.assign({}, DESC_PADRAO[k], ((DB.get("polos", k) || {}).desc) || {});
    if (!v) return "Ninguém alocado neste Polo.";
    // usa a descrição do nível ou a do nível escrito mais próximo abaixo
    for (let i = v; i >= 1; i--) { const t = d[NOTAS[i - 1]]; if (t) return t; }
    return "";
  }

  // hexágono dos Polos (como o de atributos da ficha)
  function hexagono(vals, letras, tam = 240) {
    letras = letras || vals;
    const c = tam / 2, r = tam / 2 - 34, n = POLOS.length;
    const pt = (i, f) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [c + Math.cos(a) * r * f, c + Math.sin(a) * r * f]; };
    const anel = f => POLOS.map((_, i) => pt(i, f).join(",")).join(" ");
    const dado = POLOS.map((p, i) => pt(i, Math.max(.04, vals[i] / 6)).join(",")).join(" ");
    return `<svg class="hexa" viewBox="0 0 ${tam} ${tam}" role="img" aria-label="Notas dos Polos">
      ${[1, 2, 3, 4, 5, 6].map(k => `<polygon points="${anel(k / 6)}" class="hx-a${k === 6 ? " ext" : ""}"/>`).join("")}
      ${POLOS.map((_, i) => { const [x, y] = pt(i, 1); return `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" class="hx-l"/>`; }).join("")}
      <polygon points="${dado}" class="hx-d"/>
      ${POLOS.map(([k, nome], i) => { const [x, y] = pt(i, 1.2); return `<text x="${x}" y="${y}" class="hx-t" text-anchor="middle" dominant-baseline="middle">${nome.slice(0, 3).toUpperCase()} <tspan class="hx-n">${letra(letras[i])}</tspan></text>`; }).join("")}
    </svg>`;
  }

  function abre(v) { raiz = v; atualiza(); }
  function atualiza() {
    if (!raiz || !raiz.isConnected) return;
    const vals = POLOS.map(([k]) => notaPolo(k)), brutos = POLOS.map(([k]) => brutoPolo(k)), L = ativos(), T = triagem(), me = eu();
    const lista = L.filter(m => filtro === "todos" || (filtro === "livre" ? !m.polo : m.polo === filtro)).sort((a, b) => (a.tipo === "pc" ? -1 : 1) - (b.tipo === "pc" ? -1 : 1) || a.nome.localeCompare(b.nome));
    const minhas = T.filter(m => m.por === me.id);
    raiz.innerHTML = `<section class="pg log">
      <div class="log-top">${hexagono(brutos, vals)}
        <div class="polos">${POLOS.map(([k, n], i) => `<button class="polo" data-polo="${k}"><span class="polo-n">${letra(vals[i])}</span><span><b>${n.toUpperCase()}</b><small>${E(descPolo(k, vals[i]))}</small></span><em class="${alocados(k).length >= vagas(k) ? "cheio" : ""}">${alocados(k).length}/${vagas(k)}</em></button>`).join("")}</div>
      </div>
      ${mestre() && T.length ? `<h3>TRIAGEM <em class="bd-i">${T.length}</em></h3><p class="nota">Recrutas criados pelos jogadores. Só entram no Log depois que você aprovar.</p><div class="lista">${T.map(m => cartaoMembro(m)).join("")}</div>` : ""}
      ${!mestre() && minhas.length ? `<h3>EM TRIAGEM</h3><div class="lista">${minhas.map(m => cartaoMembro(m)).join("")}</div>` : ""}
      <h3>MEMBROS <span class="h3-a">${mestre() ? '<button class="btn sm" data-lg-ops>+ OPERADORES</button>' : ""}<button class="btn sm acc" data-lg-novo>+ RECRUTA</button></span></h3>
      <div class="chips">${[["todos", "TODOS"], ...POLOS.map(([k, n]) => [k, n.toUpperCase()]), ["livre", "SEM POLO"]].map(([k, n]) => `<button class="chip${filtro === k ? " on" : ""}" data-lg-f="${k}">${n}</button>`).join("")}</div>
      <div class="lista">${lista.map(m => cartaoMembro(m)).join("") || '<p class="nota">Ninguém aqui ainda.</p>'}</div>
    </section>`;
  }
  function cartaoMembro(m) {
    const p = POLOS.find(x => x[0] === m.polo);
    return `<button class="li mb" data-lg-mb="${E(m.id)}">${UI.avatar(m)}<span><b>${E(m.nome)}</b><small>${m.status === "triagem" ? "AGUARDANDO TRIAGEM" : m.tipo === "pc" ? "OPERADOR" : "RECRUTA"}${p ? " // " + p[1].toUpperCase() : ""}</small></span><span class="mb-n">${POLOS.map(([k]) => `<i class="${m.polo === k ? "on" : ""}" title="${k}">${(m.notas || {})[k] || "-"}</i>`).join("")}</span></button>`;
  }

  // ---------- ficha do membro ----------
  function verMembro(m) {
    const podeEd = mestre() || (m.status === "triagem" && m.por === eu().id);
    const p = POLOS.find(x => x[0] === m.polo);
    UI.folha(m.tipo === "pc" ? "OPERADOR" : "RECRUTA", `
      <div class="cartao">${UI.avatar(m, "g")}<div><b>${E(m.nome)}</b><small>${m.status === "triagem" ? "AGUARDANDO TRIAGEM" : p ? "ALOCADO EM " + p[1].toUpperCase() : "SEM POLO"}</small></div></div>
      ${m.desc ? `<p class="txt">${E(m.desc).replace(/\n/g, "<br>")}</p>` : ""}
      <div class="notas-g">${POLOS.map(([k, n]) => `<div class="${m.polo === k ? "on" : ""}"><small>${n.toUpperCase()}</small><b>${(m.notas || {})[k] || "—"}</b></div>`).join("")}</div>
      ${mestre() && m.status === "ativo" ? `<label class="f"><span>Alocar no Polo</span><select class="in" id="fPolo"><option value="">Sem Polo</option>${POLOS.map(([k, n]) => { const cheio = m.polo !== k && alocados(k).length >= vagas(k); return `<option value="${k}"${m.polo === k ? " selected" : ""}${cheio ? " disabled" : ""}>${n} (${alocados(k).length}/${vagas(k)})${cheio ? " // CHEIO" : ""}</option>`; }).join("")}</select></label>` : ""}`,
      `${podeEd ? '<button class="btn" data-mb-ed>EDITAR</button>' : ""}${mestre() && m.status === "triagem" ? '<button class="btn danger" data-mb-rej>RECUSAR</button><button class="btn acc" data-mb-ok>APROVAR</button>' : ""}${mestre() && m.status === "ativo" ? '<button class="btn danger" data-mb-del>REMOVER</button>' : ""}`);
    $("#folha").onclick = async e => {
      if (e.target.closest("[data-mb-ed]")) return formMembro(m);
      if (e.target.closest("[data-mb-ok]")) { DB.patch("membros", m.id, { status: "ativo" }); UI.fechaFolha(); UI.toast(`${m.nome.toUpperCase()} ENTROU NO LOG`); return; }
      if (e.target.closest("[data-mb-rej]")) { if (await UI.pergunta(`Recusar ${m.nome}? O recruta é apagado.`, "RECUSAR")) { DB.del("membros", m.id); } return; }
      if (e.target.closest("[data-mb-del]")) { if (await UI.pergunta(`Tirar ${m.nome} do Log?`, "REMOVER")) { DB.del("membros", m.id); } return; }
    };
    const sel = $("#fPolo"); if (sel) sel.onchange = () => {
      const k = sel.value;
      if (k && m.polo !== k && alocados(k).length >= vagas(k)) { UI.toast("ESSE POLO ESTÁ CHEIO // AUMENTE AS VAGAS NO POLO", true); sel.value = m.polo || ""; return; }
      DB.patch("membros", m.id, { polo: k }); m.polo = k; UI.toast(k ? "ALOCADO" : "SEM POLO");
    };
  }
  function formMembro(m) {
    const ed = !!m; m = m ? JSON.parse(JSON.stringify(m)) : { nome: "", desc: "", tipo: "npc", notas: {}, polo: "" };
    const notaSel = k => `<select class="in" data-nota="${k}"><option value="">—</option>${NOTAS.map(n => `<option${(m.notas || {})[k] === n ? " selected" : ""}>${n}</option>`).join("")}</select>`;
    UI.folha(ed ? "EDITAR" : mestre() ? "NOVO RECRUTA" : "SUGERIR RECRUTA", `
      ${!mestre() && !ed ? '<p class="nota">O recruta vai para a triagem: o mestre revisa as notas e decide se ele entra no Log.</p>' : ""}
      <div class="foto-ed"><div id="fMbFoto">${UI.avatar(m, "g")}</div><button class="btn sm" data-mb-foto>FOTO</button></div>
      <label class="f"><span>Nome</span><input class="in" id="fMbNome" value="${E(m.nome)}" maxlength="50" autofocus></label>
      <label class="f"><span>Quem é</span><textarea class="in" id="fMbDesc" rows="3" maxlength="800" placeholder="de onde veio, o que faz, por que entrou">${E(m.desc)}</textarea></label>
      <p class="nota">Notas em cada Polo (E é a mais baixa, S a mais alta)</p>
      <div class="notas-ed">${POLOS.map(([k, n]) => `<label><small>${n.toUpperCase()}</small>${notaSel(k)}</label>`).join("")}</div>`,
      `<button class="btn acc" data-mbf-ok>${ed ? "SALVAR" : mestre() ? "ADICIONAR" : "ENVIAR PARA TRIAGEM"}</button>`);
    let foto = m.foto || "";
    $("#folha").onclick = async e => {
      if (e.target.closest("[data-mb-foto]")) { const d = await UI.pedeImagem(400); if (d) { foto = d; $("#fMbFoto").innerHTML = UI.avatar({ foto }, "g"); } return; }
      if (!e.target.closest("[data-mbf-ok]")) return;
      const nome = $("#fMbNome").value.trim(); if (!nome) { UI.toast("DÊ UM NOME", true); return; }
      const notas = {}; $$("[data-nota]").forEach(s => { if (s.value) notas[s.dataset.nota] = s.value; });
      const dados = { nome, desc: $("#fMbDesc").value.trim(), foto, notas };
      if (ed) DB.patch("membros", m.id, dados);
      else DB.put("membros", Object.assign(dados, { tipo: "npc", polo: "", status: mestre() ? "ativo" : "triagem", por: eu().id, criado: Date.now() }));
      UI.fechaFolha(); UI.toast(ed ? "SALVO" : mestre() ? "RECRUTA ADICIONADO" : "ENVIADO PARA A TRIAGEM");
    };
  }
  // ---------- Polo ----------
  function verPolo(k) {
    const n = POLOS.find(x => x[0] === k)[1], v = notaPolo(k), b = brutoPolo(k), L = alocados(k), VG = vagas(k);
    const prox = v >= 6 ? null : NOTAS[v], falta = v >= 6 ? 0 : ((v + 1) * VG - b * VG);
    const d = Object.assign({}, DESC_PADRAO[k], ((DB.get("polos", k) || {}).desc) || {});
    UI.folha(n.toUpperCase(), `
      <div class="polo-g"><span class="polo-n g">${letra(v)}</span><p class="txt">${E(descPolo(k, v))}</p></div>
      <div class="polo-bar"><i style="width:${(b / 6 * 100).toFixed(1)}%"></i>${NOTAS.map((_, i) => `<b style="left:${((i + 1) / 6 * 100).toFixed(1)}%"></b>`).join("")}</div>
      <p class="nota">Pontuação ${b.toFixed(1).replace(".", ",")} de 6. O Polo tem ${VG} vaga${VG > 1 ? "s" : ""}: soma as notas de quem está nele (E=1 até S=6) e divide por ${VG}, vaga vazia conta zero.${prox ? ` Faltam ${Math.ceil(falta - 1e-9)} pontos de nota para chegar a ${prox}.` : " Nível máximo."}</p>
      ${mestre() ? `<label class="f vagas-ed"><span>Limite de membros neste Polo</span><span class="vg"><button class="ico" data-vg="-1" aria-label="Menos">−</button><input class="in" id="fVagas" type="number" min="1" max="30" value="${VG}"><button class="ico" data-vg="1" aria-label="Mais">+</button></span></label>` : ""}
      <h4>ALOCADOS (${L.length}/${VG})</h4><div class="lista">${L.map(m => cartaoMembro(m)).join("") || '<p class="nota">Ninguém.</p>'}</div>
      <h4>O QUE CADA NÍVEL SIGNIFICA</h4>
      <div class="niveis">${NOTAS.slice().reverse().map(nn => mestre() ? `<label class="f"><span>${nn}</span><textarea class="in" rows="2" data-nv-d="${nn}" placeholder="(usa o nível abaixo)">${E(d[nn] || "")}</textarea></label>` : d[nn] ? `<div class="nv${letra(v) === nn ? " on" : ""}"><b>${nn}</b><p>${E(d[nn])}</p></div>` : "").join("")}</div>`,
      mestre() ? `<button class="btn acc" data-pl-ok>SALVAR</button>` : "");
    $("#folha").onclick = e => {
      const mb = e.target.closest("[data-lg-mb]"); if (mb) return verMembro(DB.get("membros", mb.dataset.lgMb));
      const vg = e.target.closest("[data-vg]"); if (vg) { const i = $("#fVagas"); i.value = Math.max(1, Math.min(30, (+i.value || VG) + +vg.dataset.vg)); return; }
      if (!e.target.closest("[data-pl-ok]")) return;
      const desc = {}; $$("[data-nv-d]").forEach(t => { desc[t.dataset.nvD] = t.value.trim(); });
      const nv = Math.max(1, Math.min(30, +$("#fVagas").value || VG));
      if (nv < L.length) { UI.toast(`HÁ ${L.length} MEMBROS NESTE POLO // TIRE ALGUÉM ANTES DE BAIXAR PARA ${nv}`, true); return; }
      DB.put("polos", { id: k, desc, vagas: nv }); UI.fechaFolha(); UI.toast("POLO SALVO");
    };
  }
  function addOperadores() {
    const ja = new Set(DB.list("membros").filter(m => m.user).map(m => m.user));
    const L = DB.list("users").filter(u => u.papel !== "mestre" && !ja.has(u.id));
    if (!L.length) { UI.toast("TODOS OS OPERADORES JÁ ESTÃO NO LOG"); return; }
    L.forEach(u => DB.put("membros", { nome: u.cod, foto: u.foto || "", desc: u.nome || "", tipo: "pc", user: u.id, notas: {}, polo: "", status: "ativo", por: eu().id, criado: Date.now() }));
    UI.toast(`${L.length} OPERADOR${L.length > 1 ? "ES" : ""} ADICIONADO${L.length > 1 ? "S" : ""}`);
  }

  document.addEventListener("click", e => {
    if (APP.vista !== "log") return;
    const t = e.target;
    const p = t.closest("[data-polo]"); if (p) return verPolo(p.dataset.polo);
    const mb = t.closest("#vista [data-lg-mb]"); if (mb) return verMembro(DB.get("membros", mb.dataset.lgMb));
    if (t.closest("[data-lg-novo]")) return formMembro(null);
    if (t.closest("[data-lg-ops]")) return addOperadores();
    const f = t.closest("[data-lg-f]"); if (f) { filtro = f.dataset.lgF; atualiza(); }
  });
  ["membros", "polos", "users"].forEach(c => DB.on(c, () => { if (APP.vista === "log") atualiza(); }));
  APP.VIEWS.log = { abre, atualiza };
  return { POLOS, NOTAS };
})();
