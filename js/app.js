"use strict";
// =====================================================================
// FANG // APP: sessão, login, navegação e perfil
// Papéis: "mestre" (vê e edita tudo) e "jogador".
// Na nuvem (Firebase), cada ficha é uma conta com senha; o mestre entra pela conta dele.
// Na demonstração (prévia ou ?demo) o login é local: escolhe o operador; o mestre usa a senha da ficha.
// =====================================================================
const APP = (() => {
  const K_SESSAO = "fang_sessao";
  const HASH_MESTRE = "a139ff11447e0ed8312a8311164952fa3f82e7e3494387a8000edbadd61d159f";   // mesma senha do Modo Mestre da ficha
  const VIEWS = {};
  let vista = "chat";

  // ---------- primeira vez: cria o básico ----------
  const grupo = () => ({ id: "grupo", tipo: "grupo", nome: "Canal do grupo", membros: ["*"], criada: Date.now(), ult: Date.now() });
  function semente() {
    if (DB.nuvem) return;   // na nuvem, o mestre cria o canal do grupo no primeiro acesso (sementeNuvem)
    if (!DB.get("users", "mestre")) DB.put("users", { id: "mestre", nome: "Mestre", cod: "CONTROLE", papel: "mestre", criado: Date.now() });
    if (!DB.get("convs", "grupo")) DB.put("convs", grupo());
  }
  const sementeNuvem = () => DB.quando(["convs"], () => { if (!DB.get("convs", "grupo")) DB.put("convs", grupo()); });

  // demonstração: sessão por aba (dá para testar mestre e jogador em abas diferentes). Nuvem: a conta logada.
  const eu = () => {
    if (DB.nuvem) return AUTH.uid() ? DB.get("users", AUTH.uid()) : null;
    try { return DB.get("users", sessionStorage.getItem(K_SESSAO)); } catch (e) { return null; }
  };
  const ehMestre = () => { const u = eu(); return !!u && u.papel === "mestre"; };
  const usuarios = () => DB.list("users").sort((a, b) => (a.papel === "mestre" ? -1 : 0) - (b.papel === "mestre" ? -1 : 0) || String(a.cod).localeCompare(String(b.cod)));

  // ---------- login ----------
  // seleção de operador no estilo de dossiê: fichas com faixa preta, número e foto (ou silhueta).
  // O mestre não aparece na lista: o acesso fica escondido em 5 toques seguidos no selo do FANG.
  function login() {
    document.body.className = "fora"; CFG.aplica(); if (window.INST) INST.aplica();
    const L = usuarios().filter(u => u.papel !== "mestre");
    const ficha = (u, i) => `<button class="dos" data-entra="${E(u.id)}" style="--i:${i}">
        <span class="dos-h"><span><i class="dos-q"></i>OPERADOR</span><b>141-${String(i + 1).padStart(2, "0")}</b></span>
        <span class="dos-f">${u.foto ? `<img src="${E(u.foto)}" alt="">` : '<i class="dos-sil" aria-hidden="true"></i>'}<em class="dos-v">VERIFIED</em></span>
        <span class="dos-n"><b>${E(u.cod)}</b><small>${E(u.nome || "—")}</small></span>
      </button>`;
    $("#app").innerHTML = `<section class="login">
      <div class="mesa">
        <header class="mesa-t">
          <button class="mesa-selo" data-selo aria-label="FANG">FANG</button>
          <span class="mesa-ti"><small>FIELD ASSISTED NAVIGATION GEAR // JRMG-P</small><b>SELEÇÃO DE OPERADOR</b></span>
          <span class="mesa-cod"><span>ENCRYPTED</span><span>S/N 0141</span><span>${String(L.length).padStart(2, "0")} REG.</span></span>
        </header>
        <div class="mesa-g">
          ${L.map(ficha).join("")}
          <button class="dos novo" data-novo-op style="--i:${L.length}"><span class="dos-h"><span><i class="dos-q"></i>NOVO</span><b>141-${String(L.length + 1).padStart(2, "0")}</b></span><span class="dos-f"><i class="dos-mais" aria-hidden="true">+</i></span><span class="dos-n"><b>NOVO OPERADOR</b><small>Criar ficha</small></span></button>
        </div>
        <footer class="mesa-r">
          <span class="carimbo"><small>ENTER</small><span class="cb-barras" aria-hidden="true"></span><b>VERIFIED COMPLETE</b></span>
          <p class="nota">Toque na sua ficha para entrar. Demonstração: os dados ficam neste aparelho; com o servidor ligado, cada jogador entra com a própria conta.</p>
        </footer>
      </div></section>`;
    let toques = 0, tempo = 0;
    $("[data-selo]").onclick = () => {
      const agora = Date.now(); toques = agora - tempo < 2500 ? toques + 1 : 1; tempo = agora;
      if (toques >= 5) { toques = 0; entrar("mestre"); }
    };
  }
  async function entrar(id) {
    if (DB.nuvem) {
      // nuvem: a ficha pede a senha da conta daquele operador; o mestre usa a conta mestre
      const u = id === "mestre" ? { login: "mestre", cod: "MESTRE" } : DB.get("users", id); if (!u || !u.login) return;
      pedeSenha(id === "mestre" ? "ACESSO DO MESTRE" : "ENTRAR COMO " + u.cod, async v => { try { await AUTH.entra(u.login, v); return true; } catch (e) { return AUTH.msgErro(e); } });
      return;
    }
    const u = DB.get("users", id); if (!u) return;
    if (u.papel === "mestre") {
      const ok = await pedeSenha("ACESSO DO MESTRE", async v => (await UI.sha("141:" + v)) === HASH_MESTRE || "SENHA INCORRETA"); if (!ok) return;
    }
    try { sessionStorage.setItem(K_SESSAO, id); } catch (e) {}
    inicia();
  }
  // janela de senha; verifica(v) devolve true ou a mensagem de erro
  function pedeSenha(titulo, verifica) {
    return new Promise(ok => {
      UI.folha(titulo, `<label class="f"><span>Senha</span><input class="in" id="fPin" type="password" autocomplete="current-password" autofocus></label>`, `<button class="btn acc" id="fPinOk">ENTRAR</button>`);
      let ocupado = false;
      const tenta = async () => {
        if (ocupado) return; const v = $("#fPin").value; if (!v) return;
        ocupado = true; $("#fPinOk").textContent = "...";
        const r = await verifica(v); ocupado = false;
        if (r === true) { UI.fechaFolha(); ok(true); return; }
        if ($("#fPinOk")) { $("#fPinOk").textContent = "ENTRAR"; UI.toast(r, true); $("#fPin").select(); }
      };
      $("#fPinOk").onclick = tenta; $("#fPin").onkeydown = e => { if (e.key === "Enter") tenta(); };
    });
  }
  function formOperador(u) {
    const ed = !!u; u = u || { nome: "", cod: "" };
    const comConta = DB.nuvem && !ed;   // na nuvem, criar operador = criar a conta dele
    if (DB.nuvem && !ed && eu()) { UI.toast("CADA JOGADOR CRIA A PRÓPRIA FICHA NA TELA DE ENTRADA", true); return; }
    UI.folha(ed ? "EDITAR OPERADOR" : "NOVO OPERADOR", `
      <div class="foto-ed"><div id="fOpFoto">${UI.avatar(u, "g")}</div><button class="btn sm" data-op-foto>FOTO</button></div>
      <label class="f"><span>Codinome</span><input class="in" id="fOpCod" value="${E(u.cod)}" maxlength="30" placeholder="ex.: WILD CARD" autofocus></label>
      <label class="f"><span>Nome do personagem</span><input class="in" id="fOpNome" value="${E(u.nome)}" maxlength="60" placeholder="ex.: Scott McGreggor"></label>
      ${comConta ? `<label class="f"><span>Senha (6 ou mais caracteres)</span><input class="in" id="fOpSenha" type="password" autocomplete="new-password"></label>
      <label class="f"><span>Repita a senha</span><input class="in" id="fOpSenha2" type="password" autocomplete="new-password"></label>
      <p class="nota">Guarde a senha: é com ela que você abre a sua ficha em qualquer aparelho.</p>` : ""}`,
      `${ed && u.papel !== "mestre" && ehMestre() ? '<button class="btn danger" data-op-del>REMOVER</button>' : ""}<button class="btn acc" data-op-ok>${ed ? "SALVAR" : "CRIAR"}</button>`);
    let foto = u.foto || "";
    $("#folha").onclick = async e => {
      if (e.target.closest("[data-op-foto]")) { const d = await UI.pedeImagem(320); if (d) { foto = d; $("#fOpFoto").innerHTML = UI.avatar({ foto }, "g"); } return; }
      if (e.target.closest("[data-op-del]")) { if (await UI.pergunta(`Remover ${u.cod}? As mensagens dele continuam no histórico.`, "REMOVER")) { DB.del("users", u.id); UI.toast("OPERADOR REMOVIDO"); } return; }
      if (e.target.closest("[data-op-ok]")) {
        const cod = $("#fOpCod").value.trim().toUpperCase(), nome = $("#fOpNome").value.trim();
        if (!cod) { UI.toast("DÊ UM CODINOME", true); return; }
        if (comConta) {
          const s1 = $("#fOpSenha").value, s2 = $("#fOpSenha2").value;
          if (s1.length < 6) { UI.toast("SENHA CURTA // 6 OU MAIS CARACTERES", true); return; }
          if (s1 !== s2) { UI.toast("AS SENHAS NÃO BATEM", true); return; }
          const b = e.target.closest("[data-op-ok]"); if (b.disabled) return; b.disabled = true; b.textContent = "...";
          try { const c = await AUTH.cria(s1); DB.put("users", { id: c.uid, nome, cod, foto, papel: "jogador", login: c.login, criado: Date.now() }); }
          catch (x) { b.disabled = false; b.textContent = "CRIAR"; UI.toast(AUTH.msgErro(x), true); return; }
          UI.fechaFolha(); UI.toast(`${cod} REGISTRADO`); return;
        }
        if (ed) DB.patch("users", u.id, { cod, nome, foto }); else DB.put("users", { nome, cod, foto, papel: "jogador", criado: Date.now() });
        UI.fechaFolha(); UI.toast(ed ? "OPERADOR ATUALIZADO" : `${cod} REGISTRADO`);
        if (!eu()) login();
      }
    };
  }

  // ---------- casca do app ----------
  const ABAS = [["mapa", "MAPA", "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15"], ["log", "LOG", "M12 2l9 5v10l-9 5-9-5V7z M12 7l4.5 2.5v5L12 17l-4.5-2.5v-5z"], ["chat", "CHAT", "M4 5h16v11H9l-5 4z"], ["perfil", "PERFIL", "M12 12a4 4 0 100-8 4 4 0 000 8z M4 21c1-4 4.5-6 8-6s7 2 8 6"]];
  function inicia() {
    const u = eu(); if (!u) return login();
    document.body.className = "dentro" + (u.papel === "mestre" ? " mestre" : "");
    CFG.aplica();
    $("#app").innerHTML = `
      <header class="topo"><b class="topo-m">FANG</b><span class="topo-v" id="topoV"></span><span class="topo-l" aria-hidden="true"><span class="sinal"><i></i><i></i><i></i><i></i></span>LINK // CRIPT.</span><span class="topo-u">${UI.avatar(u, "p")}<b>${E(u.cod)}</b>${u.papel === "mestre" ? '<i class="tag-m">MESTRE</i>' : ""}</span><span class="topo-h" id="topoH"></span><span class="bat" aria-hidden="true"><i></i><i></i><i></i><i></i></span></header>
      <main id="vista"></main>
      <nav class="abas">${ABAS.map(([k, n, d], i) => `<button data-aba="${k}" aria-label="${n}"><small class="ab-n">0${i + 1}</small><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${n}</span><em class="bd" id="bd-${k}" hidden></em></button>`).join("")}</nav>`;
    relogio(); vai(lembrada() || "chat", true);
    if (window.INST) INST.aplica();   // pane ligada pelo mestre trava o app do jogador
  }
  function relogio() { const h = $("#topoH"); if (h) h.textContent = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); }
  setInterval(relogio, 15000);
  const lembrada = () => { try { return localStorage.getItem("fang_aba"); } catch (e) { return null; } };
  function vai(k, primeira) {
    if (!VIEWS[k]) k = "chat";
    const de = ABAS.findIndex(a => a[0] === vista), para = ABAS.findIndex(a => a[0] === k);
    vista = k; try { localStorage.setItem("fang_aba", k); } catch (e) {}
    $$(".abas [data-aba]").forEach(b => b.classList.toggle("on", b.dataset.aba === k));
    $("#topoV").textContent = (ABAS.find(a => a[0] === k) || [, ""])[1];
    const v = $("#vista"); v.className = "v-" + k; v.innerHTML = "";
    VIEWS[k].abre(v);
    if (!primeira) { v.style.setProperty("--dx", (para < de ? -1 : 1) * 18 + "px"); UI.anima(v, "troca"); }   // desliza para o lado da aba escolhida
  }
  function redesenha(k) { if (vista === k && $("#vista") && VIEWS[k].atualiza) VIEWS[k].atualiza($("#vista")); }

  // ---------- perfil ----------
  let subPerfil = "perfil";   // PERFIL | CONFIGURAÇÕES
  VIEWS.perfil = {
    abre(v) { this.atualiza(v); },
    atualiza(v) {
      const u = eu(); if (!u) return;
      const seg = `<div class="seg pf-seg">${[["perfil", "PERFIL"], ["config", "CONFIGURAÇÕES"]].map(([k, n]) => `<button data-pf="${k}"${subPerfil === k ? ' class="on"' : ""}>${n}</button>`).join("")}</div>`;
      if (subPerfil === "config") { v.innerHTML = `<section class="pg">${seg}<div id="cfgW">${CFG.tela()}</div></section>`; CFG.liga($("#cfgW", v)); return; }
      const ops = usuarios().filter(x => x.papel !== "mestre"), npcs = DB.list("npcs").sort((a, b) => a.nome.localeCompare(b.nome));
      v.innerHTML = `<section class="pg">${seg}
        <div class="cartao eu">${UI.avatar(u, "g")}<div><b>${E(u.cod)}</b><small>${E(u.papel === "mestre" ? "MESTRE // ACESSO TOTAL" : u.nome || "")}</small></div><button class="btn sm" data-ed-eu>EDITAR</button></div>
        ${u.papel === "mestre" ? `
        <h3>OPERADORES ${DB.nuvem ? "" : '<button class="btn sm" data-novo-op>+ ADICIONAR</button>'}</h3>${DB.nuvem ? '<p class="nota">Cada jogador cria a própria ficha, com senha, na tela de entrada.</p>' : ""}
        <div class="lista">${ops.map(o => `<button class="li" data-ed-op="${E(o.id)}">${UI.avatar(o)}<span><b>${E(o.cod)}</b><small>${E(o.nome)}</small></span></button>`).join("") || '<p class="nota">Nenhum jogador ainda.</p>'}</div>
        ${window.INST ? INST.painel() : ""}
        <h3>CONTATOS NPC <button class="btn sm" data-novo-npc>+ NPC</button></h3>
        <p class="nota">Personagens que você usa para falar com os jogadores no chat. Eles aparecem como contatos no FANG de quem recebe a mensagem.</p>
        <div class="lista">${npcs.map(n => `<button class="li" data-ed-npc="${E(n.id)}">${UI.avatar(n)}<span><b>${E(n.nome)}</b><small>${E(n.desc || "")}</small></span></button>`).join("") || '<p class="nota">Nenhum NPC ainda.</p>'}</div>
        ${DB.nuvem ? "" : `<h3>DEMONSTRAÇÃO</h3>
        <button class="btn danger" data-zera>APAGAR TODOS OS DADOS DESTE APARELHO</button>`}` : `
        <p class="nota">Canais monitorados pela Jormungand. O mestre tem acesso a todas as conversas.</p>`}
        <button class="btn" data-sair>SAIR</button>
        <p class="nota">FANG // PROTÓTIPO JORMUNGAND // v0.1</p>
      </section>`;
    },
  };
  function formNpc(n) {
    const ed = !!n; n = n || { nome: "", desc: "" };
    UI.folha(ed ? "EDITAR NPC" : "NOVO CONTATO NPC", `
      <div class="foto-ed"><div id="fNpcFoto">${UI.avatar(n, "g")}</div><button class="btn sm" data-npc-foto>FOTO</button></div>
      <label class="f"><span>Nome no chat</span><input class="in" id="fNpcNome" value="${E(n.nome)}" maxlength="40" placeholder="ex.: Ledger" autofocus></label>
      <label class="f"><span>Descrição curta (aparece embaixo do nome)</span><input class="in" id="fNpcDesc" value="${E(n.desc)}" maxlength="60" placeholder="ex.: arquivista"></label>`,
      `${ed ? '<button class="btn danger" data-npc-del>REMOVER</button>' : ""}<button class="btn acc" data-npc-ok>${ed ? "SALVAR" : "CRIAR"}</button>`);
    let foto = n.foto || "";
    $("#folha").onclick = async e => {
      if (e.target.closest("[data-npc-foto]")) { const d = await UI.pedeImagem(320); if (d) { foto = d; $("#fNpcFoto").innerHTML = UI.avatar({ foto }, "g"); } return; }
      if (e.target.closest("[data-npc-del]")) { if (await UI.pergunta(`Remover ${n.nome}? As mensagens já enviadas continuam.`, "REMOVER")) { DB.del("npcs", n.id); UI.fechaFolha(); } return; }
      if (e.target.closest("[data-npc-ok]")) {
        const nome = $("#fNpcNome").value.trim(); if (!nome) { UI.toast("DÊ UM NOME", true); return; }
        if (ed) DB.patch("npcs", n.id, { nome, desc: $("#fNpcDesc").value.trim(), foto }); else DB.put("npcs", { nome, desc: $("#fNpcDesc").value.trim(), foto });
        UI.fechaFolha();
      }
    };
  }

  // ---------- cliques gerais ----------
  document.addEventListener("click", async e => {
    const t = e.target;
    const en = t.closest("[data-entra]"); if (en) return entrar(en.dataset.entra);
    if (t.closest("[data-novo-op]")) return formOperador(null);
    const ab = t.closest("[data-aba]"); if (ab) return vai(ab.dataset.aba);
    const pf = t.closest("[data-pf]"); if (pf) { if (subPerfil !== pf.dataset.pf) { subPerfil = pf.dataset.pf; redesenha("perfil"); UI.anima($("#vista"), "troca-s"); } return; }
    if (t.closest("[data-ed-eu]")) return formOperador(eu());
    const eo = t.closest("[data-ed-op]"); if (eo) return formOperador(DB.get("users", eo.dataset.edOp));
    if (t.closest("[data-novo-npc]")) return formNpc(null);
    const ep = t.closest("[data-ed-npc]"); if (ep) return formNpc(DB.get("npcs", ep.dataset.edNpc));
    if (t.closest("[data-sair]")) {
      if (DB.nuvem) { DB.desassina(); AUTH.sai(); return; }   // a troca de conta leva de volta à tela de entrada
      try { sessionStorage.removeItem(K_SESSAO); } catch (e) {} return login();
    }
    if (t.closest("[data-zera]")) { if (await UI.pergunta("Apagar tudo deste aparelho: operadores, conversas, log e mapa?", "APAGAR TUDO")) { DB.zera(); try { sessionStorage.removeItem(K_SESSAO); } catch (e) {} semente(); login(); } }
  });
  let authPronto = !DB.nuvem;
  DB.on("estado", () => redesenha("perfil"));
  DB.on("users", () => {
    if (!authPronto) return;
    if (DB.nuvem && AUTH.uid() && !eu()) return;   // perfil ainda sendo criado
    if (!eu() || document.body.classList.contains("fora")) return login();
    redesenha("perfil");
  });
  DB.on("npcs", () => redesenha("perfil"));

  function boot() {
    if (!DB.nuvem) { semente(); eu() ? inicia() : login(); return; }
    // nuvem: mostra "conectando", carrega as fichas (públicas) e espera o Firebase dizer quem está logado
    document.body.className = "fora"; CFG.aplica();
    $("#app").innerHTML = `<section class="login"><div class="mesa"><p class="mesa-con">CONECTANDO AO SERVIDOR<span class="dot"></span></p></div></section>`;
    DB.publico();
    AUTH.muda(user => {
      authPronto = true;
      if (!user) { DB.desassina(); DB.quando(["users"], login); return; }
      DB.quando(["users"], () => aguardaPerfil(user.uid));
    });
  }
  // depois do login: acha (ou cria, no caso do mestre) o perfil e abre o app
  function aguardaPerfil(uid) {
    const abre = u => { DB.assinaTudo(uid, u.papel === "mestre"); if (u.papel === "mestre") sementeNuvem(); inicia(); };
    let u = DB.get("users", uid);
    if (u) return abre(u);
    if (AUTH.login() === "mestre") return abre(DB.put("users", { id: uid, cod: "CONTROLE", nome: "Mestre", papel: "mestre", login: "mestre", criado: Date.now() }));
    // ficha recém-criada: o perfil chega em instantes
    const fim = Date.now() + 10000;
    const tenta = () => { u = DB.get("users", uid); if (u) { solta(); abre(u); } else if (Date.now() > fim) { solta(); UI.toast("FICHA NÃO ENCONTRADA // ENTRE DE NOVO", true); AUTH.sai(); } };
    const solta = DB.on("users", tenta), t = setInterval(() => { if (Date.now() > fim || DB.get("users", uid)) { clearInterval(t); tenta(); } }, 500);
  }
  return { boot, eu, ehMestre, usuarios, vai, redesenha, VIEWS, get vista() { return vista; } };
})();
window.APP = APP;
