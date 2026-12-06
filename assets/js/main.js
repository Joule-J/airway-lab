/* =========================================================================
   AIRWAY LAB — shared layout, smooth page navigation and page renderers
   İçerik content/*.json'dan gelir (assets/js/data.js yükler → window.LAB)

   Sayfa geçişleri: linke tıklanınca sayfa yeniden yüklenmez; hedef sayfanın
   <main id="page"> içeriği arka planda alınır ve yumuşak bir geçişle değiştirilir.
   Header/footer yerinde kalır. Her sayfa yine kendi URL'sine sahiptir.
   ========================================================================= */
(function () {
  let L; // window.LAB_READY çözülünce dolar (assets/js/data.js)
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pageName = () => document.body.dataset.page;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = {
    arrow: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 8h12M9 3l5 5-5 5"/></svg>`,
    diag: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 12L12 4M5.5 4H12v6.5"/></svg>`,
    share: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 10V2M5 5l3-3 3 3M3 8v5.5h10V8"/></svg>`,
    link: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M6.5 9.5l3-3M7 4.5l1.2-1.2a2.8 2.8 0 0 1 4 4L11 8.5M9 11.5l-1.2 1.2a2.8 2.8 0 0 1-4-4L5 7.5"/></svg>`
  };
  const logoMark = `<img class="logo__mark" src="assets/img/logo/mark.svg" alt="" width="34" height="34">`;
  const memberById = id => L.team.find(m => m.id === id);
  const researchById = id => L.research.find(r => r.id === id);
  const fmtDate = d => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  /* ---------------- per-page cleanup (listeners, observers, canvas) ---------------- */
  let cleanups = [];
  const onCleanup = fn => cleanups.push(fn);
  const runCleanup = () => { cleanups.forEach(fn => { try { fn(); } catch (e) {} }); cleanups = []; };
  const listen = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); onCleanup(() => target.removeEventListener(type, fn, opts)); };

  /* ---------------- placeholder portrait (until real photos exist) ---------------- */
  function hash(str) { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
  function avatar(m) {
    if (m.photo) return `<img src="${esc(m.photo)}" alt="${esc(m.name)}" loading="lazy">`;
    const h = hash(m.name), hue = h % 360;
    const initials = m.name.replace(/(Prof\.|Dr\.|Assoc\.)/g, "").trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("");
    return `<svg viewBox="0 0 100 125" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(m.name)}">
      <defs><linearGradient id="g${h}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="hsl(${hue} 20% 93%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 14% 84%)"/></linearGradient></defs>
      <rect width="100" height="125" fill="url(#g${h})"/>
      <circle cx="50" cy="50" r="17" fill="hsl(${hue} 10% 76%)"/>
      <path d="M16 125c3-25 17-37 34-37s31 12 34 37z" fill="hsl(${hue} 10% 76%)"/>
      <text x="9" y="22" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="12" fill="hsl(${hue} 10% 35%)">${esc(initials)}</text>
    </svg>`;
  }

  /* ---------------- project cover: real photo, or themed line-art placeholder ---------------- */
  const motifFor = { epithelium: "cells", asthma: "lungs", copd: "alveoli", cf: "petri", pollution: "molecule", cfd: "bronchi" };
  function cover(p) {
    if (p.image) return `<img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy">`;
    const r = researchById(p.program), c = r ? r.color : "#888";
    return `<div class="cover" style="--c:${esc(c)}"><img class="cover__art" src="assets/img/deco/${motifFor[p.program] || "flask"}.svg" alt="" loading="lazy" onerror="this.remove()"></div>`;
  }

  /* ---------------- line illustrations for research programs ---------------- */
  const art = {
    epithelium: `<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">
      ${[0, 1, 2, 3, 4].map(i => `<rect x="${8 + i * 21}" y="56" width="19" height="40" rx="6"/><circle cx="${17.5 + i * 21}" cy="80" r="4"/>
      ${[0, 1, 2].map(k => `<path class="acc" d="M${12 + i * 21 + k * 5} 56c-2-6 2-10 0-16"/>`).join("")}`).join("")}</svg>`,
    asthma: `<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="1.2">
      <circle cx="60" cy="60" r="46"/><circle cx="60" cy="60" r="36" stroke-dasharray="3 4"/>
      <path class="acc" d="M60 34c10 0 22 8 22 26s-12 26-22 26-20-10-20-26 10-26 20-26z" stroke-width="1.6"/><circle cx="60" cy="60" r="8"/></svg>`,
    copd: `<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="1.2">
      <path d="M60 8v30M60 38L38 58M60 38l22 20"/>
      ${[[30, 72, 16], [52, 84, 13], [86, 72, 16], [68, 92, 12], [40, 98, 10], [90, 96, 10]].map(([x, y, r], i) => `<circle ${i % 2 ? 'class="acc"' : ""} cx="${x}" cy="${y}" r="${r}"/>`).join("")}</svg>`,
    cf: `<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">
      ${[0, 1, 2, 3].map(i => `<path ${i === 1 ? 'class="acc" stroke-width="1.8"' : ""} d="M6 ${30 + i * 20}c14-12 24 12 38 0s24 12 38 0 24 12 32 4"/>`).join("")}
      <circle cx="30" cy="40" r="3" fill="currentColor"/><circle cx="74" cy="78" r="3" fill="currentColor"/></svg>`,
    pollution: `<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="1.2">
      <path d="M24 70a18 18 0 0 1 8-34 24 24 0 0 1 46-4 18 18 0 0 1 18 38z"/>
      ${[[30, 90, 2.5], [48, 98, 3.5], [66, 88, 2], [82, 100, 3], [40, 108, 2], [92, 84, 2], [58, 108, 2.5]].map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" ${i % 2 ? 'class="acc"' : 'fill="currentColor"'}/>`).join("")}</svg>`,
    cfd: `<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">
      ${[0, 1, 2, 3, 4, 5].map(i => `<path ${i === 2 || i === 3 ? 'class="acc"' : ""} d="M6 ${24 + i * 14}C40 ${24 + i * 14} 46 ${60 + (i - 2.5) * 4} 60 ${60 + (i - 2.5) * 4}S84 ${24 + i * 14} 114 ${24 + i * 14}"/>`).join("")}</svg>`
  };

  /* ---------------- shared chrome (rendered once) ---------------- */
  const links = [["index.html", "Home", "home"], ["research.html", "Research", "research"], ["projects.html", "Projects", "projects"], ["team.html", "People", "team"], ["publications.html", "Publications", "publications"]];
  const activeFor = { person: "team", project: "projects" };

  function chrome() {
    document.body.insertAdjacentHTML("afterbegin", `
      <header class="header"><div class="container header__in">
        <a href="index.html" class="logo" aria-label="${esc(L.name)} home">${logoMark}
          <span class="logo__text"><span class="logo__name">${esc(L.name)} Lab</span><span class="logo__sub">Respiratory Research</span></span></a>
        <nav class="nav">${links.map(([h, t, p]) => `<a href="${h}" data-nav="${p}">${t}</a>`).join("")}</nav>
        <a class="header__cta" href="#contact">Get in touch</a>
        <button class="menu-btn" aria-label="Menu"><span></span><span></span></button>
      </div></header>
      <div class="mobile-menu">
        <nav>${links.map(([h, t], i) => `<a href="${h}">${t}<span>0${i + 1}</span></a>`).join("")}<a href="#contact">Contact<span>0${links.length + 1}</span></a></nav>
        <div class="mono muted">${esc(L.email)}</div>
      </div>`);

    document.body.insertAdjacentHTML("beforeend", `
      <footer class="site-footer" id="contact"><div class="container">
        <div class="sf__top">
          <a href="index.html" class="logo">${logoMark}<span class="logo__text"><span class="logo__name">${esc(L.name)} Lab</span><span class="logo__sub">${esc(L.institution)}</span></span></a>
          <nav class="sf__nav">${links.map(([h, t]) => `<a href="${h}">${t}</a>`).join("")}</nav>
        </div>
        <div class="sf__bottom">
          <span><a href="mailto:${esc(L.email)}">${esc(L.email)}</a> · ${esc(L.city)}</span>
          <span>© ${new Date().getFullYear()} ${esc(L.name)} Lab</span>
        </div>
      </div></footer>`);

    $(".menu-btn").addEventListener("click", () => document.body.classList.toggle("menu-open"));
    $$(".mobile-menu a").forEach(a => a.addEventListener("click", () => document.body.classList.remove("menu-open")));
    const h = $(".header");
    const onScroll = () => h.classList.toggle("is-scrolled", scrollY > 20);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
  }
  function updateActiveNav() {
    const p = activeFor[pageName()] || pageName();
    $$("[data-nav]").forEach(a => a.classList.toggle("is-active", a.dataset.nav === p));
  }

  /* ---------------- smooth navigation (no full reload) ---------------- */
  const cache = new Map();
  const fetchPage = url => {
    const key = url.split("#")[0];
    if (!cache.has(key)) cache.set(key, fetch(key, { credentials: "same-origin" }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch(e => { cache.delete(key); throw e; }));
    return cache.get(key);
  };
  const isInternal = a => {
    if (!a || a.target || a.hasAttribute("download")) return false;
    const href = a.getAttribute("href") || "";
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return false;
    const u = new URL(href, location.href);
    return u.origin === location.origin && /(\.html|\/)$/.test(u.pathname);
  };

  let navigating = false;
  async function go(url, push = true) {
    if (navigating) return;
    navigating = true;
    const u = new URL(url, location.href);
    try {
      const html = await fetchPage(u.href);
      const doc = new DOMParser().parseFromString(html, "text/html");
      const next = doc.getElementById("page");
      if (!next) throw new Error("no #page");
      const swap = () => {
        runCleanup();
        $("#page").innerHTML = next.innerHTML;
        document.body.dataset.page = doc.body.dataset.page;
        document.title = doc.title;
        const desc = doc.querySelector('meta[name="description"]');
        if (desc) $('meta[name="description"]')?.setAttribute("content", desc.getAttribute("content"));
        if (push) history.pushState({}, "", u.href);
        scrollTo({ top: 0, behavior: "instant" });
        initPage();
      };
      if (document.startViewTransition && !reduced) {
        await document.startViewTransition(swap).finished;
      } else {
        const main = $("#page");
        main.classList.add("is-leaving");
        await new Promise(r => setTimeout(r, reduced ? 0 : 220));
        swap();
        main.classList.remove("is-leaving");
      }
    } catch (e) {
      location.href = u.href; // fall back to a normal page load
    } finally {
      navigating = false;
    }
  }

  function router() {
    document.addEventListener("click", e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest("a");
      if (!isInternal(a)) return;
      const u = new URL(a.getAttribute("href"), location.href);
      // same page, only a hash change → let the browser scroll
      if (u.pathname === location.pathname && u.search === location.search && u.hash) return;
      e.preventDefault();
      document.body.classList.remove("menu-open");
      go(u.href);
    });
    // prefetch on hover for an instant feel
    document.addEventListener("pointerover", e => {
      const a = e.target.closest && e.target.closest("a");
      if (isInternal(a)) fetchPage(new URL(a.getAttribute("href"), location.href).href).catch(() => {});
    });
    addEventListener("popstate", () => go(location.href, false));
  }

  /* ---------------- reveals & small animations ---------------- */
  function splitLines(el) {
    if (el.dataset.split) return; el.dataset.split = 1;
    el.innerHTML = el.innerHTML.split(/<br\s*\/?>/i)
      .map((line, i) => `<span class="line"><span style="--ld:${(i * 0.09).toFixed(2)}s">${line.trim()}</span></span>`).join("");
  }
  function reveals() {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    $$("#page [data-reveal], #page .split").forEach(el => io.observe(el));
    onCleanup(() => io.disconnect());
  }
  function statement() {
    $$("#page .statement").forEach(el => {
      el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span class="w">${esc(w)}</span>`).join(" ");
      const words = $$(".w", el);
      const update = () => {
        const r = el.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (innerHeight * 0.8 - r.top) / (r.height + innerHeight * 0.25)));
        const n = Math.round(p * words.length);
        words.forEach((w, i) => w.classList.toggle("on", i < n));
      };
      listen(window, "scroll", update, { passive: true }); update();
    });
  }
  function counters() {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      const el = e.target, to = +el.dataset.count, dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || "";
      const start = performance.now();
      (function tick(now) {
        const p = Math.min(1, (now - start) / 1800), v = to * (1 - Math.pow(1 - p, 4));
        el.textContent = v.toFixed(dec) + suf;
        if (p < 1) requestAnimationFrame(tick);
      })(start);
    }), { threshold: 0.5 });
    $$("#page [data-count]").forEach(el => io.observe(el));
    onCleanup(() => io.disconnect());
  }

  /* ---------------- themed background graphics ----------------
     <section data-deco="flask 88 12 180 -12, bronchi 4 60 320">
     = image name, x %, y %, width px, rotation deg (optional) */
  function decorate() {
    const items = [];
    $$("#page [data-deco]").forEach(sec => {
      sec.classList.add("has-deco");
      sec.dataset.deco.split(",").forEach(spec => {
        const [name, x, y, w, rot = 0] = spec.trim().split(/\s+/);
        const img = new Image();
        img.className = "deco"; img.alt = ""; img.loading = "lazy";
        img.src = `assets/img/deco/${name}.svg`;
        img.onerror = () => img.remove();
        img.style.cssText = `left:${x}%;top:${y}%;width:${w}px;--r:${rot}deg`;
        sec.prepend(img);
        items.push({ img, sec, speed: 0.04 + (hash(spec) % 5) * 0.015 });
      });
    });
    if (!items.length || reduced) return;
    const update = () => items.forEach(({ img, sec, speed }) => {
      const r = sec.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      img.style.transform = `translate3d(0, ${(r.top - innerHeight / 2) * -speed}px, 0) rotate(var(--r))`;
    });
    listen(window, "scroll", update, { passive: true }); update();
  }

  /* ---------------- templates ---------------- */
  const researchCard = (r, i) => `
    <a class="rcard" href="research.html#${esc(r.id)}" style="--c:${esc(r.color)};--d:${(i % 3) * 0.08}s" data-reveal>
      <div class="rcard__top"><span class="mono rcard__num">${esc(r.number)} / ${String(L.research.length).padStart(2, "0")}</span><span class="rcard__dot"></span></div>
      <div class="rcard__art">${art[r.id] || ""}</div>
      <div><h3 class="d-4">${esc(r.title)}</h3><p>${esc(r.short)}</p></div>
      <span class="rcard__go">${icon.diag}</span>
    </a>`;

  const personUrl = m => `person.html?id=${encodeURIComponent(m.id)}`;
  const projectUrl = p => `project.html?id=${encodeURIComponent(p.id)}`;
  const memberCard = (m, i = 0) => `
    <a class="member" href="${personUrl(m)}" data-group="${esc(m.group)}" data-reveal style="--d:${(i % 4) * 0.07}s">
      <div class="member__photo">${avatar(m)}<div class="member__bio">${esc(m.bio)}<div class="mono">View profile →</div></div></div>
      <div class="member__info"><span class="member__name">${esc(m.name)}</span><span class="member__role">${esc(m.role)}</span></div>
    </a>`;

  const projectCard = (p, i = 0) => {
    const r = researchById(p.program);
    return `
    <a class="pcard" href="${projectUrl(p)}" data-reveal style="--d:${(i % 3) * 0.08}s">
      <div class="pcard__img">${cover(p)}</div>
      <div class="pcard__meta mono"><span>${fmtDate(p.date)}</span><span class="pcard__tag">${esc(p.tag)}</span></div>
      <h3 class="pcard__title">${esc(p.title)}</h3>
      <p class="pcard__sum">${esc(p.summary)}</p>
      ${r ? `<span class="pcard__prog mono"><i style="background:${esc(r.color)}"></i>${esc(r.title)}</span>` : ""}
    </a>`;
  };
  const projectsSorted = () => [...L.projects].sort((a, b) => b.date.localeCompare(a.date));

  // "Prof. Dr. Mert Arslan" -> "Arslan M" (author format used in data.js)
  const authorKey = m => {
    const parts = m.name.replace(/(Prof\.|Dr\.|Assoc\.)/g, "").trim().split(/\s+/);
    return `${parts[parts.length - 1]} ${parts[0][0]}`;
  };

  const pubRow = p => `
    <a class="pub" href="${esc(p.doi)}" data-year="${p.year}" data-tags="${esc(p.tags.join(" "))}" data-reveal>
      <span class="pub__year mono">${p.year}</span>
      <div><div class="pub__title">${esc(p.title)}</div><div class="pub__authors">${esc(p.authors)}</div></div>
      <span class="pub__journal">${esc(p.journal)}</span>
      <span class="pub__go">${icon.diag}</span>
    </a>`;

  const positionsBox = () => `
    <aside class="positions" id="positions" data-reveal>
      <div class="positions__ring"></div>
      <div><span class="mono muted">Open positions</span><h3 class="d-3" style="margin-top:12px">Join the lab</h3></div>
      <ul>${L.positions.map(p => `<li><span>${esc(p.title)}</span><span class="muted">${esc(p.type)}</span></li>`).join("")}</ul>
      <a class="btn" href="mailto:${esc(L.email)}?subject=Application">Apply by email ${icon.arrow}</a>
    </aside>`;

  /* ---------------- pages ---------------- */
  function renderHome() {
    const M = L.mission, N = L.now;
    $("[data-mission]").textContent = M.statement;
    $("[data-pillars]").innerHTML = M.pillars.map((p, i) => `
      <div class="pillar" data-reveal style="--d:${i * 0.08}s"><h3 class="d-4">${esc(p.title)}</h3><p class="muted">${esc(p.text)}</p></div>`).join("");
    $("[data-now-summary]").textContent = N.summary;
    $("[data-now]").innerHTML = N.items.map((it, i) => `
      <li data-reveal style="--d:${i * 0.06}s"><span class="mono muted">${esc(it.label)}</span><p>${esc(it.text)}</p></li>`).join("");
    $("[data-now-updated]").textContent = N.updated;
    $$("[data-founded]").forEach(e => (e.textContent = L.founded));
    $$("[data-team-count]").forEach(e => (e.textContent = L.team.length));
    $$("[data-pub-count]").forEach(e => (e.textContent = L.publications.length));
    $$("[data-research-count]").forEach(e => (e.textContent = L.research.length));
  }

  function renderResearch() {
    $("[data-rlist]").innerHTML = L.research.map(r => {
      const lead = memberById(r.lead);
      const n = L.publications.filter(p => p.tags.includes(r.id)).length;
      const projs = L.projects.filter(p => p.program === r.id);
      return `
      <div class="ritem" id="${esc(r.id)}" style="--c:${esc(r.color)}">
        <button class="ritem__head" aria-expanded="false">
          <span class="ritem__num mono">${esc(r.number)}</span><span class="ritem__title">${esc(r.title)}</span>
          <span class="ritem__status"><i></i>${esc(r.status)} · ${esc(r.years)}</span><span class="ritem__plus">+</span>
        </button>
        <div class="ritem__body"><div><div class="ritem__grid">
          <div></div>
          <div><p>${esc(r.description)}</p><div class="tags">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div></div>
          <div class="kv">
            <div><span class="mono muted">Lead</span>${lead ? `<a href="${personUrl(lead)}">${esc(lead.name)}</a>` : "—"}</div>
            <div><span class="mono muted">Funding</span><span>${esc(r.funding)}</span></div>
            <div><span class="mono muted">Period</span><span>${esc(r.years)}</span></div>
            <div><span class="mono muted">Papers</span><a href="publications.html?topic=${esc(r.id)}">${n} publication${n === 1 ? "" : "s"}</a></div>
            ${projs.length ? `<div><span class="mono muted">Projects</span><span>${projs.map(p => `<a href="${projectUrl(p)}">${esc(p.title)}</a>`).join("<br>")}</span></div>` : ""}
          </div>
        </div></div></div>
      </div>`;
    }).join("");

    $$(".ritem").forEach(item => $(".ritem__head", item).addEventListener("click", () => {
      const open = item.classList.toggle("is-open");
      $(".ritem__head", item).setAttribute("aria-expanded", open);
    }));
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
  }

  function renderProjects() {
    const tags = ["All", ...new Set(L.projects.map(p => p.tag))];
    $("[data-ptags]").innerHTML = tags.map((t, i) => `<button class="chip ${i ? "" : "is-active"}" data-t="${esc(t)}">${esc(t)}</button>`).join("");
    const list = projectsSorted();
    $("[data-plist]").innerHTML = list.map(projectCard).join("");
    $$("[data-project-count]").forEach(e => (e.textContent = L.projects.length));
    $$("[data-ptags] .chip").forEach(chip => chip.addEventListener("click", () => {
      $$("[data-ptags] .chip").forEach(c => c.classList.toggle("is-active", c === chip));
      $$("[data-plist] .pcard").forEach((el, i) => el.classList.toggle("is-hidden", chip.dataset.t !== "All" && list[i].tag !== chip.dataset.t));
    }));
  }

  function renderProject() {
    const id = new URLSearchParams(location.search).get("id");
    const p = L.projects.find(x => x.id === id);
    const root = $("[data-project]");
    if (!p) {
      root.innerHTML = `<div class="container" style="padding-block:200px 80px"><h1 class="d-2">Project not found.</h1>
        <p class="lead" style="margin:20px 0 32px">This project doesn't exist or has moved.</p><a class="btn" href="projects.html">All projects ${icon.arrow}</a></div>`;
      return;
    }
    const r = researchById(p.program);
    const team = (p.team || []).map(memberById).filter(Boolean);
    const related = projectsSorted().filter(x => x.id !== p.id).sort((a, b) => (b.program === p.program) - (a.program === p.program)).slice(0, 3);
    const url = location.href;
    document.title = `${p.title} — ${L.name} Lab`;
    $('meta[name="description"]')?.setAttribute("content", p.summary);

    root.innerHTML = `
      <article class="article">
        <header class="article__head container">
          <div class="crumbs mono"><a href="index.html">Home</a><span>/</span><a href="projects.html">Projects</a><span>/</span><span>${esc(p.tag)}</span></div>
          <div class="article__meta mono"><span>${fmtDate(p.date)}</span><span class="pcard__tag">${esc(p.tag)}</span>${r ? `<a href="research.html#${esc(r.id)}"><i style="background:${esc(r.color)}"></i>${esc(r.title)}</a>` : ""}</div>
          <h1 class="d-1 split">${esc(p.title)}</h1>
          <p class="lead article__sum" data-reveal>${esc(p.summary)}</p>
        </header>
        <div class="article__cover container" data-reveal>${cover(p)}</div>
        <div class="article__layout container">
          <aside class="article__side">
            <div class="share">
              <span class="mono muted">Share</span>
              <button class="share__btn" data-share>${icon.share}<span>Share</span></button>
              <button class="share__btn" data-copy>${icon.link}<span>Copy link</span></button>
              <a class="share__btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(p.title)}&url=${encodeURIComponent(url)}"><b>X</b><span>Post</span></a>
              <a class="share__btn" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}"><b>in</b><span>LinkedIn</span></a>
              <a class="share__btn" href="mailto:?subject=${encodeURIComponent(p.title)}&body=${encodeURIComponent(p.summary + "\n\n" + url)}"><b>@</b><span>Email</span></a>
            </div>
            ${team.length ? `<div class="article__team"><span class="mono muted">Team</span>${team.map(m => `<a href="${personUrl(m)}" class="chipp"><span class="chipp__av">${avatar(m)}</span>${esc(m.name)}</a>`).join("")}</div>` : ""}
          </aside>
          <div class="article__body">${p.body.map((t, i) => `<p data-reveal style="--d:${i * 0.05}s">${esc(t)}</p>`).join("")}</div>
        </div>
      </article>
      <section class="section section--soft"><div class="container">
        <div class="sec-head"><span class="mono label">More projects</span><h2 class="d-2">Keep reading</h2><a class="link-arrow" href="projects.html">All projects ${icon.arrow}</a></div>
        <div class="pgrid">${related.map(projectCard).join("")}</div>
      </div></section>`;

    const toast = msg => {
      let t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.append(t); }
      t.textContent = msg; t.classList.add("is-on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("is-on"), 1800);
    };
    const copy = () => navigator.clipboard?.writeText(url).then(() => toast("Link copied"), () => toast(url));
    $("[data-copy]").addEventListener("click", copy);
    $("[data-share]").addEventListener("click", () => {
      if (navigator.share) navigator.share({ title: p.title, text: p.summary, url }).catch(() => {});
      else copy();
    });
  }

  function renderTeam() {
    const groups = ["All", ...new Set(L.team.map(m => m.group))];
    $("[data-filters]").innerHTML = groups.map((g, i) => `<button class="chip ${i ? "" : "is-active"}" data-g="${esc(g)}">${esc(g)}<span class="n">${g === "All" ? L.team.length : L.team.filter(m => m.group === g).length}</span></button>`).join("");
    $("[data-team]").innerHTML = L.team.map(memberCard).join("");
    $$("[data-filters] .chip").forEach(chip => chip.addEventListener("click", () => {
      $$("[data-filters] .chip").forEach(c => c.classList.toggle("is-active", c === chip));
      $$("[data-team] .member").forEach(m => m.classList.toggle("is-hidden", chip.dataset.g !== "All" && m.dataset.group !== chip.dataset.g));
    }));
    $("[data-positions]").innerHTML = positionsBox();
    $$("[data-team-count]").forEach(e => (e.textContent = L.team.length));
  }

  function renderPublications() {
    const years = ["All", ...new Set(L.publications.map(p => p.year))];
    const topics = [["all", "All programs"], ...L.research.map(r => [r.id, r.title])];
    let year = "All", topic = new URLSearchParams(location.search).get("topic") || "all", q = "";

    $("[data-years]").innerHTML = years.map(y => `<button class="chip ${y === "All" ? "is-active" : ""}" data-y="${y}">${y}</button>`).join("");
    $("[data-topic]").innerHTML = topics.map(([id, t]) => `<option value="${esc(id)}" ${id === topic ? "selected" : ""}>${esc(t)}</option>`).join("");
    $("[data-pubs]").innerHTML = L.publications.map(pubRow).join("");
    $$("[data-pub-count]").forEach(e => (e.textContent = L.publications.length));

    const apply = () => {
      let n = 0;
      $$("[data-pubs] .pub").forEach(el => {
        const ok = (year === "All" || el.dataset.year === String(year)) &&
          (topic === "all" || el.dataset.tags.split(" ").includes(topic)) &&
          (!q || el.textContent.toLowerCase().includes(q));
        el.classList.toggle("is-hidden", !ok); if (ok) { n++; el.classList.add("is-in"); }
      });
      $("[data-shown]").textContent = n;
    };
    $$("[data-years] .chip").forEach(c => c.addEventListener("click", () => {
      $$("[data-years] .chip").forEach(x => x.classList.toggle("is-active", x === c)); year = c.dataset.y; apply();
    }));
    $("[data-topic]").addEventListener("change", e => { topic = e.target.value; apply(); });
    $("[data-search]").addEventListener("input", e => { q = e.target.value.trim().toLowerCase(); apply(); });
    apply();
  }

  function renderPerson() {
    const id = new URLSearchParams(location.search).get("id");
    const idx = L.team.findIndex(m => m.id === id);
    const root = $("[data-person]");
    if (idx < 0) {
      root.innerHTML = `<div class="container" style="padding-block:200px 80px"><h1 class="d-2">Person not found.</h1>
        <p class="lead" style="margin:20px 0 32px">This profile doesn't exist or has moved.</p><a class="btn" href="team.html">Back to people ${icon.arrow}</a></div>`;
      return;
    }
    const m = L.team[idx];
    const prev = L.team[(idx - 1 + L.team.length) % L.team.length], next = L.team[(idx + 1) % L.team.length];
    const pubs = L.publications.filter(p => p.authors.includes(authorKey(m)));
    const programs = L.research.filter(r => r.lead === m.id || (m.programs || []).includes(r.id));
    const projs = projectsSorted().filter(p => (p.team || []).includes(m.id));
    const colleagues = L.team.filter(o => o.id !== m.id && (o.programs || []).some(p => (m.programs || []).includes(p))).slice(0, 4);
    document.title = `${m.name} — ${L.name} Lab`;
    $('meta[name="description"]')?.setAttribute("content", `${m.name}, ${m.role} at the ${L.fullName}. ${m.focus}.`);

    root.innerHTML = `
      <section class="page-hero person-hero"><div class="container">
        <div class="crumbs mono"><a href="index.html">Home</a><span>/</span><a href="team.html">People</a><span>/</span><span>${esc(m.name)}</span></div>
        <div class="person">
          <div class="person__photo member__photo" data-reveal>${avatar(m)}</div>
          <div class="person__main">
            <span class="mono label">${esc(m.group)}</span>
            <h1 class="d-1 split">${esc(m.name)}</h1>
            <p class="person__role">${esc(m.role)}</p>
            <p class="lead" data-reveal style="--d:.15s">${esc(m.bio)}</p>
            <div class="person__links" data-reveal style="--d:.25s">
              <a class="btn" href="mailto:${esc(m.email || L.email)}">Email ${icon.arrow}</a>
              <a class="btn btn--line" href="${esc(m.scholar || "#")}">Google Scholar</a>
              <a class="btn btn--line" href="${esc(m.orcid || "#")}">ORCID</a>
            </div>
          </div>
        </div>
      </div></section>

      <section class="section section--tight" style="padding-top:0"><div class="container">
        <div class="person__facts">
          <div><span class="mono muted">Research focus</span><p>${esc(m.focus)}</p></div>
          <div><span class="mono muted">Email</span><p><a href="mailto:${esc(m.email || L.email)}">${esc(m.email || L.email)}</a></p></div>
          <div><span class="mono muted">Education</span>${(m.education || []).map(e => `<p>${esc(e)}</p>`).join("") || "<p>—</p>"}</div>
        </div>
      </div></section>

      ${programs.length ? `<section class="section section--soft"><div class="container">
        <div class="sec-head"><span class="mono label">Research</span><h2 class="d-2">Programs</h2><span></span></div>
        <div class="rgrid" style="background:var(--bg)">${programs.map(researchCard).join("")}</div>
      </div></section>` : ""}

      ${projs.length ? `<section class="section"><div class="container">
        <div class="sec-head"><span class="mono label">Projects</span><h2 class="d-2">Current work</h2><span></span></div>
        <div class="pgrid">${projs.map(projectCard).join("")}</div>
      </div></section>` : ""}

      <section class="section"><div class="container">
        <div class="sec-head"><span class="mono label">Publications</span><h2 class="d-2">Selected papers <em>${pubs.length}</em></h2><span></span></div>
        ${pubs.length ? `<div class="pubs">${pubs.map(pubRow).join("")}</div>` : `<p class="lead">No publications listed yet.</p>`}
      </div></section>

      ${colleagues.length ? `<section class="section section--soft"><div class="container">
        <div class="sec-head"><span class="mono label">Works with</span><h2 class="d-2">Colleagues</h2><a class="link-arrow" href="team.html">All people ${icon.arrow}</a></div>
        <div class="team-grid">${colleagues.map(memberCard).join("")}</div>
      </div></section>` : ""}

      <nav class="person-nav container">
        <a href="${personUrl(prev)}"><span class="mono muted">← Previous</span><strong>${esc(prev.name)}</strong></a>
        <a href="${personUrl(next)}" style="text-align:right"><span class="mono muted">Next →</span><strong>${esc(next.name)}</strong></a>
      </nav>`;
  }

  /* ---------------- page lifecycle ---------------- */
  const renderers = { home: renderHome, research: renderResearch, projects: renderProjects, project: renderProject, team: renderTeam, publications: renderPublications, person: renderPerson };
  function initPage() {
    (renderers[pageName()] || (() => {}))();
    updateActiveNav();
    $$("#page .marquee__track").forEach(t => { t.innerHTML += t.innerHTML; });
    $$("#page .split").forEach(splitLines);
    decorate();
    statement();
    counters();
    reveals();
    const canvas = document.getElementById("airway");
    if (canvas && window.Airway) onCleanup(window.Airway.mount(canvas));
  }

  window.LAB_READY.then(lab => {
    L = lab;
    chrome();
    router();
    initPage();
  }).catch(err => {
    console.error(err);
    $("#page").insertAdjacentHTML("afterbegin", `<p class="container" style="padding-top:120px">Content could not be loaded.</p>`);
  });
})();
