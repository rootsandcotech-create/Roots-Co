/* Cabinet ACTION : comportements du site (sans dependance). */
(() => {
  // sécurité : toute page est servie en HTTPS (sauf en local)
  if (location.protocol === "http:" && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { location.replace("https:" + location.href.substring(location.protocol.length)); return; }
  const EN = document.documentElement.lang === "en", T = (fr, en) => (EN ? en : fr);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const json = (id) => { const el = document.getElementById(id); return el ? JSON.parse(el.textContent) : null; };
  const ICON = (name) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(window.CA_ICONS || {})[name] || ""}</svg>`;

  /* palette (apercu pour validation : ?apercu ou ?palette=rouge|bleu|sobre) */
  const q = new URLSearchParams(location.search);
  const saved = q.get("palette") || (() => { try { return localStorage.getItem("ca_palette"); } catch { return null; } })();
  if (saved && saved !== "rouge") document.documentElement.dataset.palette = saved;
  if (q.get("palette")) try { localStorage.setItem("ca_palette", q.get("palette")); } catch {}
  if (q.has("statique")) document.documentElement.classList.add("static");
  if (q.has("apercu")) {
    const chip = document.createElement("div");
    chip.className = "preview-chip";
    chip.innerHTML = `Palette ${["rouge", "bleu", "sobre"].map((p) => `<button data-p="${p}" class="${(saved || "rouge") === p ? "on" : ""}">${p}</button>`).join("")}`;
    chip.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const p = b.dataset.p; try { localStorage.setItem("ca_palette", p); } catch {}
      if (p === "rouge") delete document.documentElement.dataset.palette; else document.documentElement.dataset.palette = p;
      $$("button", chip).forEach((x) => x.classList.toggle("on", x === b));
    });
    document.body.append(chip);
  }

  /* en-tete, barre de progression, menu mobile */
  const head = $(".head"), bar = $(".progress i");
  let docH = 0, ticking = false;
  const measure = () => { docH = Math.max(1, document.documentElement.scrollHeight - innerHeight); };
  const paint = () => {
    ticking = false;
    head && head.classList.toggle("scrolled", scrollY > 8);
    if (bar) bar.style.transform = `scaleX(${Math.min(1, scrollY / docH)})`;
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(paint); } };
  measure(); paint();
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { measure(); onScroll(); }, { passive: true });
  addEventListener("load", () => { measure(); paint(); });
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
  $(".burger")?.addEventListener("click", () => document.body.classList.toggle("menu"));
  $$(".nav a").forEach((a) => a.addEventListener("click", () => document.body.classList.remove("menu")));

  /* apparition au defilement */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  $$("[data-reveal]").forEach((el) => io.observe(el));

  /* compteurs */
  const fmt = (n) => n.toLocaleString(EN ? "en-GB" : "fr-FR").replace(/ /g, " ");
  const co = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; co.unobserve(e.target);
    const end = +e.target.dataset.count, dur = reduce ? 1 : 1400, t0 = performance.now();
    const tick = (t) => { const p = Math.min(1, (t - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - p, 3))); e.target.firstChild.nodeValue = e.target.hasAttribute("data-raw") ? String(v) : fmt(v); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  $$("[data-count]").forEach((el) => { el.prepend(document.createTextNode("0")); co.observe(el); });

  /* halo qui suit la souris sur les cartes */
  if (matchMedia("(hover: hover)").matches) $$(".card").forEach((c) => { let raf = 0, ev; c.addEventListener("pointermove", (e) => { ev = e; if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const r = c.getBoundingClientRect(); c.style.setProperty("--mx", ev.clientX - r.left + "px"); c.style.setProperty("--my", ev.clientY - r.top + "px"); }); }, { passive: true }); });

  /* bandeaux defilants : on double le contenu */
  $$(".marquee .track, .film .track").forEach((t) => { t.innerHTML += t.innerHTML; });

  /* onglets (expertises de l'accueil) */
  $$("[data-tabs]").forEach((root) => {
    const tabs = $$("[role=tab]", root), panels = $$("[role=tabpanel]", root);
    const open = (id) => { tabs.forEach((t) => t.setAttribute("aria-selected", t.getAttribute("aria-controls") === id)); panels.forEach((p) => p.classList.toggle("on", p.id === id)); };
    tabs.forEach((t) => t.addEventListener("click", () => open(t.getAttribute("aria-controls"))));
    const h = location.hash.slice(1), known = panels.some((p) => p.id === h);
    open(known ? h : panels[0].id);
    if (known) setTimeout(() => { const s = document.getElementById("expertises"); s && s.scrollIntoView(); }, 60);
    root.openTab = open;
  });

  /* carte regionale et bureaux : un seul bureau actif, partage entre la carte, les onglets et les fiches */
  $$("[data-region]").forEach((root) => {
    const show = (id) => {
      $$(".pin", root).forEach((p) => p.classList.toggle("on", p.dataset.id === id));
      $$(".land.hl", root).forEach((p) => p.classList.toggle("on", p.dataset.c === id));
      $$(".office", root).forEach((o) => o.classList.toggle("on", o.dataset.id === id));
      $$(".otab", root).forEach((o) => o.classList.toggle("on", o.dataset.id === id));
      root.dataset.current = id;
    };
    $$(".pin", root).forEach((p) => { p.addEventListener("click", () => show(p.dataset.id)); p.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(p.dataset.id); } }); });
    $$(".office", root).forEach((o) => o.addEventListener("click", (e) => { if (!e.target.closest("a")) show(o.dataset.id); }));
    $$(".otab", root).forEach((o) => o.addEventListener("click", () => show(o.dataset.id)));
    show("togo");
  });

  /* heure locale des bureaux */
  const clocks = $$(".clock[data-tz]");
  const tickClock = () => clocks.forEach((c) => { try { c.textContent = new Intl.DateTimeFormat(EN ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: c.dataset.tz }).format(new Date()); } catch {} });
  if (clocks.length) { tickClock(); setInterval(tickClock, 30000); }

  /* bouton flottant : visible apres un peu de defilement, jamais sur la page contact */
  const fab = $(".fab");
  if (fab) {
    if (/contact\.html$/.test(location.pathname)) fab.remove();
    else { const f = () => fab.classList.toggle("show", scrollY > 700); addEventListener("scroll", f, { passive: true }); f(); }
  }

  /* video de la regie : pause et lecture */
  const vid = $("video.pbg"), vctl = $(".vctl");
  if (vid && vctl) {
    if (reduce) { vid.pause(); vid.removeAttribute("autoplay"); }
    const sync = () => { vctl.innerHTML = ICON(vid.paused ? "play" : "pause"); vctl.setAttribute("aria-label", vid.paused ? T("Lancer la vidéo", "Play the video") : T("Mettre la vidéo en pause", "Pause the video")); };
    vctl.addEventListener("click", () => { vid.paused ? vid.play() : vid.pause(); sync(); });
    let userPaused = reduce;
    vctl.addEventListener("click", () => { userPaused = vid.paused; });
    new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { if (!userPaused) vid.play().catch(() => {}); } else vid.pause(); sync(); }), { threshold: 0.05 }).observe(vid);
    sync();
  }

  /* fiche d'une reference */
  const refm = $("[data-refm]");
  if (refm) {
    const data = json("ref-data"), main = $(".vis img", refm), th = $(".thumbs", refm);
    const photo = (i, r) => { const p = r.photos[i]; main.src = p[0]; main.alt = p[1]; $$("button", th).forEach((b, k) => b.classList.toggle("on", k === i)); };
    const openRef = (id) => {
      const r = data[id]; if (!r) return;
      $("[data-r=nom]", refm).textContent = r.nom; $("[data-r=secteur]", refm).textContent = r.secteur; $("[data-r=texte]", refm).textContent = r.texte;
      $("[data-r=supports]", refm).innerHTML = r.supports.map((s) => `<li>${s}</li>`).join("");
      $(".lgo", refm).innerHTML = r.logo ? `<img src="${r.logo}" alt="${r.nom}">` : "";
      th.innerHTML = r.photos.map((p, i) => `<button type="button" aria-label="${p[1]}"><img src="${p[0]}" alt=""></button>`).join("");
      $$("button", th).forEach((b, i) => b.addEventListener("click", () => photo(i, r)));
      photo(0, r); refm.hidden = false; document.body.style.overflow = "hidden";
    };
    const close = () => { refm.hidden = true; document.body.style.overflow = ""; };
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-ref]"); if (b) openRef(b.dataset.ref); else if (e.target === refm || e.target.closest(".refm .x")) close(); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !refm.hidden) close(); });
  }

  /* parcours du passager */
  const jr = $("[data-journey]");
  if (jr) {
    const stops = json("journey-data"), view = $(".stop-view", jr), img = $("img", view), t = $("h3", view), p = $("p", view), dims = $(".dims", view);
    const btns = $$(".stop", jr);
    const go = (i) => {
      const s = stops[i];
      btns.forEach((b, k) => b.classList.toggle("on", k === i));
      view.classList.remove("sw"); void view.offsetWidth; view.classList.add("sw");
      img.src = s.img; img.alt = s.title; img.style.objectPosition = s.pos || "50% 50%";
      t.textContent = s.title; p.textContent = s.text;
      dims.innerHTML = s.tags.map((x) => `<span class="dim">${ICON(x[0])}${x[1]}</span>`).join("");
    };
    btns.forEach((b, i) => b.addEventListener("click", () => { clearInterval(auto); go(i); }));
    let cur = 0, auto = null;
    go(0);
    if (!reduce) { auto = setInterval(() => { cur = (cur + 1) % stops.length; go(cur); }, 5200); jr.addEventListener("pointerenter", () => clearInterval(auto)); }
  }

  /* selection de supports (catalogue) */
  const KEY = "ca_sel";
  const getSel = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
  const setSel = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch {} };
  const catRoot = $("[data-catalog]");
  if (catRoot) {
    const selbar = $(".sel-bar"), cnt = $("[data-sel-count]");
    const refresh = () => {
      const sel = getSel();
      $$(".add", catRoot).forEach((b) => { const on = sel.some((s) => s.id === b.dataset.id); b.classList.toggle("on", on); b.innerHTML = on ? `${ICON("check")}${T("Dans ma sélection", "In my selection")}` : `${ICON("plus")}${T("Ajouter à ma sélection", "Add to my selection")}`; });
      if (cnt) cnt.textContent = sel.length + (EN ? (sel.length > 1 ? " media" : " medium") : (sel.length > 1 ? " supports" : " support"));
      selbar && selbar.classList.toggle("show", sel.length > 0);
    };
    catRoot.addEventListener("click", (e) => {
      const b = e.target.closest(".add"); if (!b) return;
      let sel = getSel();
      if (sel.some((s) => s.id === b.dataset.id)) sel = sel.filter((s) => s.id !== b.dataset.id); else sel.push({ id: b.dataset.id, name: b.dataset.name });
      setSel(sel); refresh();
    });
    $("[data-sel-clear]")?.addEventListener("click", () => { setSel([]); refresh(); });
    $$(".chip[data-filter]").forEach((c) => c.addEventListener("click", () => {
      $$(".chip[data-filter]").forEach((x) => x.classList.toggle("on", x === c));
      const f = c.dataset.filter;
      $$(".item", catRoot).forEach((it) => it.classList.toggle("hide", f !== "all" && !it.dataset.zone.split(" ").includes(f)));
    }));
    refresh();
  }

  /* explorateur d'emplacements (Togocel) */
  const emp = $("[data-emp]");
  if (emp) {
    const data = json("emp-data"); let kind = "aeroport";
    const list = $(".emp-list", emp), view = $(".emp-view", emp), tabs = $$(".chip[data-kind]", emp);
    const render = () => {
      list.innerHTML = data[kind].map((e, i) => `<button data-i="${i}"><img loading="lazy" src="${e.img}" alt=""><span>${e.lieu}<small>${e.dim}</small></span></button>`).join("");
      pick(0);
    };
    const pick = (i) => {
      const e = data[kind][i]; $$("button", list).forEach((b, k) => b.classList.toggle("on", k === i));
      $("img", view).src = e.img; $("img", view).alt = e.lieu;
      $("[data-e=lieu]", view).textContent = e.lieu; $("[data-e=dim]", view).textContent = e.dim; $("[data-e=sup]", view).textContent = e.support; $("[data-e=ecl]", view).textContent = e.eclairage;
    };
    list.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) pick(+b.dataset.i); });
    tabs.forEach((t) => t.addEventListener("click", () => { kind = t.dataset.kind; tabs.forEach((x) => x.classList.toggle("on", x === t)); render(); }));
    render();
  }

  /* lightbox */
  const lb = document.createElement("div"); lb.className = "lb"; lb.innerHTML = `<button aria-label="${T("Fermer", "Close")}">${ICON("x")}</button><img alt=""><p></p>`; document.body.append(lb);
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-lightbox]");
    if (t && !e.target.closest("button,a")) { const im = $("img", t); $("img", lb).src = im.dataset.full || im.currentSrc || im.src; $("p", lb).textContent = im.alt || ""; lb.classList.add("on"); }
    else if (e.target.closest(".lb") && (e.target === lb || e.target.closest("button"))) lb.classList.remove("on");
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape") lb.classList.remove("on"); });

  /* assistant de contact */
  const wiz = $("[data-wiz]");
  if (wiz) {
    const OFFICES = { Togo: { name: "Lomé" }, "Bénin": { name: "Cotonou" }, Niger: { name: "Niamey" } };
    const MAIL = "contact@cabinet-action.com", COUNTRY_EN = { "Bénin": "Benin" };
    const st = { who: "", needs: new Set(), country: "Togo", timing: "" };
    const steps = $$(".wstep", wiz), barEl = $(".wiz-top .bar i", wiz), lab = $(".wiz-top small", wiz);
    let cur = 0;
    const show = (i) => { cur = Math.max(0, Math.min(steps.length - 1, i)); steps.forEach((s, k) => s.classList.toggle("on", k === cur)); barEl.style.width = ((cur + 1) / steps.length) * 100 + "%"; lab.textContent = T(`Étape ${cur + 1} sur ${steps.length}`, `Step ${cur + 1} of ${steps.length}`); if (cur === steps.length - 1) recap(); };
    const val = (n) => ($(`[name=${n}]`, wiz) || {}).value?.trim() || "";
    const text = () => {
      const sel = getSel(), who = st.who ? `, ${st.who.toLowerCase()}` : "";
      const lines = [T(`Bonjour ACTION,`, `Hello ACTION,`), ``, T(`Je suis ${val("nom") || "(nom)"}${val("societe") ? " de " + val("societe") : ""}${who}.`, `I am ${val("nom") || "(name)"}${val("societe") ? " from " + val("societe") : ""}${who}.`)];
      if (st.needs.size) lines.push(T(`Mon besoin : ${[...st.needs].join(", ")}.`, `What I need: ${[...st.needs].join(", ")}.`));
      if (sel.length) lines.push(T(`Supports qui m'intéressent : ${sel.map((s) => s.name).join(" ; ")}.`, `Media I am interested in: ${sel.map((s) => s.name).join(" ; ")}.`));
      lines.push(T(`Pays concerné : ${st.country}.`, `Country: ${COUNTRY_EN[st.country] || st.country}.`));
      if (st.timing) lines.push(T(`Échéance : ${st.timing}.`, `Timing: ${st.timing}.`));
      if (val("message")) lines.push(``, val("message"));
      const c = val("contact"); lines.push(``, c ? T(`Pour me répondre : ${c}`, `To reply to me: ${c}`) : T(`Merci de me répondre sur ce numéro.`, `Please reply to me on this number.`));
      return lines.join("\n");
    };
    const recap = () => {
      $("[data-recap]", wiz).textContent = text();
      const sl = $("[data-sel-list]", wiz); const sel = getSel();
      sl.innerHTML = sel.map((s) => `<span>${s.name}<button type="button" data-rm="${s.id}" aria-label="${T("Retirer", "Remove")}">${ICON("x")}</button></span>`).join("");
      
    };
    wiz.addEventListener("click", (e) => {
      const opt = e.target.closest(".opt");
      if (opt) {
        const g = opt.dataset.group, v = opt.dataset.value;
        if (g === "needs") { opt.classList.toggle("on"); opt.classList.contains("on") ? st.needs.add(v) : st.needs.delete(v); }
        else { $$(`.opt[data-group="${g}"]`, wiz).forEach((x) => x.classList.toggle("on", x === opt)); st[g] = v; }
        return;
      }
      if (e.target.closest("[data-next]")) return show(cur + 1);
      if (e.target.closest("[data-prev]")) return show(cur - 1);
      const rm = e.target.closest("[data-rm]"); if (rm) { setSel(getSel().filter((s) => s.id !== rm.dataset.rm)); recap(); return; }
      const send = e.target.closest("[data-send]");
      if (send) {
        const t = text(), kind = send.dataset.send, ok = $(".ok", wiz);
        if (kind === "mail") location.href = `mailto:${MAIL}?subject=${encodeURIComponent(T("Prise de contact depuis le site", "Enquiry from the website"))}&body=${encodeURIComponent(t)}`;
        if (kind === "copy") { navigator.clipboard?.writeText(t); ok.textContent = T("Message copié. Vous pouvez le coller où vous voulez.", "Message copied. You can paste it wherever you like."); ok.classList.add("on"); }
      }
    });
    wiz.addEventListener("input", () => { if (cur === steps.length - 1) recap(); });
    const sel = getSel(); if (sel.length) { $("[data-sel-banner]", wiz)?.removeAttribute("hidden"); const sb = $("[data-sel-banner] b", wiz); if (sb) sb.textContent = sel.length + (EN ? (sel.length > 1 ? " media" : " medium") : (sel.length > 1 ? " supports" : " support")); }
    const need = q.get("besoin"); if (need) $$(`.opt[data-group="needs"]`, wiz).forEach((o) => { if (o.dataset.value.toLowerCase().includes(need.toLowerCase())) { o.classList.add("on"); st.needs.add(o.dataset.value); } });
    $$(".opt[data-group=country][data-value=Togo]", wiz).forEach((o) => o.classList.add("on"));
    show(0);
  }
})();
