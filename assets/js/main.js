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

  /* clean URLs: GitHub Pages serves /research for research.html, so show the address
     without ".html" (old links like /research.html or /index.html still work) */
  if (/\.html$/.test(location.pathname)) {
    const clean = location.pathname.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
    history.replaceState(history.state, "", clean + location.search + location.hash);
  }

  /* ---------------- very light smooth scrolling (Lenis) ----------------
     lerp 0.16 (default 0.1) = only a touch of smoothing; off for reduced motion
     or if the CDN script didn't load. */
  const lenis = !reduced && window.Lenis ? new window.Lenis({ autoRaf: true, lerp: 0.16, wheelMultiplier: 0.95, anchors: true }) : null;
  const jumpTo = target => lenis ? lenis.scrollTo(target, { immediate: true, force: true }) :
    (typeof target === "number" ? scrollTo({ top: target, behavior: "instant" }) : target.scrollIntoView({ behavior: "instant", block: "start" }));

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
  const links = [["./", "Home", "home"], ["research", "Research", "research"], ["projects", "Projects", "projects"], ["team", "People", "team"], ["publications", "Publications", "publications"]];
  const activeFor = { person: "team", project: "projects", "news-item": "home", program: "research" };

  const mapsUrl = () => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([L.addressName, L.address].filter(Boolean).join(", "))}`;
  const telHref = n => "tel:" + String(n || "").replace(/[^\d+]/g, "");
  const ico = {
    pin: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M8 14.5s4.5-4.2 4.5-8a4.5 4.5 0 0 0-9 0c0 3.8 4.5 8 4.5 8z"/><circle cx="8" cy="6.5" r="1.6"/></svg>`,
    mail: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1.8" y="3.5" width="12.4" height="9" rx="1.5"/><path d="M2.5 4.5L8 9l5.5-4.5"/></svg>`,
    phone: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M5.5 2.5l1.3 3-1.6 1.1a7.5 7.5 0 0 0 4.2 4.2l1.1-1.6 3 1.3-.4 2.3c-.1.5-.5.8-1 .8A11 11 0 0 1 2.4 3.9c0-.5.3-.9.8-1z"/></svg>`,
    copy: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="5" y="5" width="8.5" height="8.5" rx="1.5"/><path d="M11 5V3.5A1 1 0 0 0 10 2.5H3.5a1 1 0 0 0-1 1V10a1 1 0 0 0 1 1H5"/></svg>`
  };

  function chrome() {
    const place = L.addressName || L.institution;
    document.body.insertAdjacentHTML("afterbegin", `
      <header class="header">
        <div class="container header__in">
          <a href="./" class="logo" aria-label="${esc(L.name)} home">${logoMark}
            <span class="logo__text"><span class="logo__name">${esc(L.name)} Lab</span><span class="logo__sub">Respiratory Research</span></span></a>
          <nav class="nav">${links.map(([h, t, p]) => `<a href="${h}" data-nav="${p}">${t}</a>`).join("")}</nav>
          <a class="header__cta" href="contact" data-nav="contact">Get in touch</a>
          <button class="menu-btn" aria-label="Menu"><span></span><span></span></button>
        </div>
      </header>
      <div class="mobile-menu">
        <nav>${links.map(([h, t], i) => `<a href="${h}">${t}<span>0${i + 1}</span></a>`).join("")}<a href="contact">Contact<span>0${links.length + 1}</span></a></nav>
        <div class="mono muted">${esc(L.email)}</div>
      </div>`);

    document.body.insertAdjacentHTML("beforeend", `
      <footer class="site-footer" id="footer"><div class="container">
        <div class="sf__grid">
          <div class="sf__brand">
            <a href="./" class="logo">${logoMark}<span class="logo__text"><span class="logo__name">${esc(L.name)} Lab</span><span class="logo__sub">${esc(L.fullName)}</span></span></a>
            ${L.tagline ? `<p class="sf__tag">${esc(L.tagline)}</p>` : ""}
          </div>
          <div class="sf__col">
            <span class="mono muted">Visit us</span>
            <p><strong>${esc(place)}</strong><br>${esc(L.address || L.city)}</p>
            <a class="sf__link" href="${mapsUrl()}" target="_blank" rel="noopener">Directions ${icon.diag}</a>
          </div>
          <div class="sf__col">
            <span class="mono muted">Contact</span>
            <p><a href="mailto:${esc(L.email)}">${esc(L.email)}</a>${L.phone ? `<br><a href="${telHref(L.phone)}">${esc(L.phone)}</a>` : ""}</p>
            <a class="sf__link" href="contact">Get in touch ${icon.arrow}</a>
          </div>
          <div class="sf__col">
            <span class="mono muted">Explore</span>
            <nav class="sf__nav">${links.map(([h, t]) => `<a href="${h}">${t}</a>`).join("")}</nav>
          </div>
        </div>
        <div class="sf__bottom">
          <span>© ${new Date().getFullYear()} ${esc(L.name)} Lab · ${esc(L.city)}</span>
          <a href="#" data-top>Back to top ↑</a>
        </div>
      </div></footer>`);
    backToTop();

    $(".menu-btn").addEventListener("click", () => document.body.classList.toggle("menu-open"));
    $$(".mobile-menu a").forEach(a => a.addEventListener("click", () => document.body.classList.remove("menu-open")));
    const h = $(".header");
    const onScroll = () => h.classList.toggle("is-scrolled", scrollY > 20);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
  }
  /* "Back to top" in the footer */
  function backToTop() {
    document.addEventListener("click", e => {
      if (!e.target.closest("[data-top]")) return;
      e.preventDefault();
      lenis ? lenis.scrollTo(0) : scrollTo({ top: 0, behavior: "smooth" });
    });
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
    // site pages: "/", "/research" (clean URL) or a legacy "/research.html"
    return u.origin === location.origin && /(\.html|\/|\/[^./]+)$/.test(u.pathname);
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
        jumpTo(0);
        initPage();
        const anchor = u.hash && document.getElementById(decodeURIComponent(u.hash.slice(1)));
        if (anchor) jumpTo(anchor);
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
    $$("#page [data-reveal], #page .split").forEach(el => {
      if (el.closest(".hero")) requestAnimationFrame(() => el.classList.add("is-in"));   // above the fold
      else io.observe(el);
    });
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
    <a class="rcard" href="${programUrl(r)}" style="--c:${esc(r.color)};--d:${(i % 3) * 0.08}s" data-reveal>
      <div class="rcard__top"><span class="mono rcard__num">${esc(r.number)} / ${String(L.research.length).padStart(2, "0")}</span><span class="rcard__dot"></span></div>
      ${r.image ? `<div class="rcard__photo"><img src="${esc(r.image)}" alt="${esc(r.title)}" loading="lazy"></div>` : `<div class="rcard__art">${art[r.id] || ""}</div>`}
      <div><h3 class="d-4">${esc(r.title)}</h3><p>${esc(r.short)}</p></div>
      <span class="rcard__go">${icon.diag}</span>
    </a>`;

  const personUrl = m => `person?id=${encodeURIComponent(m.id)}`;
  const programUrl = r => `program?id=${encodeURIComponent(r.id)}`;
  const projectUrl = p => `project?id=${encodeURIComponent(p.id)}`;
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

  /* ---------------- share box (project & news pages) ---------------- */
  const shareBox = (title, text, url) => `
    <div class="share">
      <span class="mono muted">Share</span>
      <button class="share__btn" data-share>${icon.share}<span>Share</span></button>
      <button class="share__btn" data-copy>${icon.link}<span>Copy link</span></button>
      <a class="share__btn" href="mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text + "\n\n" + url)}">${ico.mail}<span>Email</span></a>
    </div>`;
  function wireShare(title, text, url) {
    const toast = msg => {
      let t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.append(t); }
      t.textContent = msg; t.classList.add("is-on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("is-on"), 1800);
    };
    const copy = () => navigator.clipboard?.writeText(url).then(() => toast("Link copied"), () => toast(url));
    $("[data-copy]").addEventListener("click", copy);
    $("[data-share]").addEventListener("click", () => {
      if (navigator.share) navigator.share({ title, text, url }).catch(() => {});
      else copy();
    });
  }

  /* ---------------- news ---------------- */
  const newsUrl = n => `news?id=${encodeURIComponent(n.id)}`;
  const newsSorted = () => [...L.news].filter(n => n.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const newsMotif = { funding: "flask", milestone: "lungs", conference: "microscope", award: "molecule", hiring: "cells", publication: "petri" };
  const newsCover = n => n.image
    ? `<img src="${esc(n.image)}" alt="${esc(n.title)}" loading="lazy">`
    : `<div class="cover" style="--c:#6b7a8f"><img class="cover__art" src="assets/img/deco/${newsMotif[String(n.tag).toLowerCase()] || "bronchi"}.svg" alt="" loading="lazy" onerror="this.remove()"></div>`;
  const newsCard = n => `
    <a class="pcard ncard" href="${newsUrl(n)}">
      <div class="pcard__img">${newsCover(n)}</div>
      <div class="pcard__meta mono"><span>${fmtDate(n.date)}</span><span class="pcard__tag">${esc(n.tag)}</span></div>
      <h3 class="pcard__title">${esc(n.title)}</h3>
      ${n.summary ? `<p class="pcard__sum">${esc(n.summary)}</p>` : ""}
      <span class="link-arrow ncard__more">Read more ${icon.arrow}</span>
    </a>`;

  // big image slide for the home slider: title + short summary inside the picture
  const newsSlide = n => `
    <a class="ncard nslide" href="${newsUrl(n)}">
      <div class="nslide__img">${newsCover(n)}</div>
      <div class="nslide__text">
        <div class="nslide__meta mono"><span>${fmtDate(n.date)}</span><span class="nslide__tag">${esc(n.tag)}</span></div>
        <h3 class="nslide__title">${esc(n.title)}</h3>
        ${n.summary ? `<p class="nslide__sum">${esc(n.summary)}</p>` : ""}
        <span class="nslide__more">Read more ${icon.arrow}</span>
      </div>
    </a>`;

  function slider() {
    const vp = $("[data-slider]"), track = $("[data-news]");
    if (!vp || !track) return;
    const originals = $$(".ncard", track);
    const n = originals.length;
    const dots = $("[data-dots]");
    $("[data-prev]").innerHTML = `<span style="display:inline-flex;transform:scaleX(-1)">${icon.arrow}</span>`;
    $("[data-next]").innerHTML = icon.arrow;
    if (n < 2) { $$("[data-prev],[data-next]").forEach(b => (b.disabled = true)); return; }

    /* endless loop: a copy of every slide follows the real ones. Moving past the last
       real slide keeps scrolling right into the copies; once it settles there it jumps
       back (invisibly) to the matching real slide — so it never rewinds or stops. */
    originals.forEach(c => {
      const k = c.cloneNode(true);
      k.setAttribute("aria-hidden", "true"); k.tabIndex = -1; k.classList.add("is-clone");
      track.appendChild(k);
    });
    const cards = $$(".ncard", track);
    const step = () => cards[1].offsetLeft - cards[0].offsetLeft;
    const index = () => Math.round(vp.scrollLeft / step());
    const jump = i => { vp.style.scrollSnapType = "none"; vp.scrollLeft = i * step(); vp.offsetWidth; vp.style.scrollSnapType = ""; };
    const to = i => vp.scrollTo({ left: i * step(), behavior: reduced ? "auto" : "smooth" });
    const next = () => { if (index() >= n) jump(index() - n); to(index() + 1); };
    const prev = () => { if (index() <= 0) jump(index() + n); to(index() - 1); };
    // after any scroll settles inside the copies, hop back to the real slide
    let settle = null;
    const normalize = () => { const i = index(); if (i >= n) jump(i - n); sync(); };
    const sync = () => $$("button", dots).forEach((b, k) => b.classList.toggle("is-active", k === index() % n));

    dots.innerHTML = Array.from({ length: n }, (_, i) => `<button aria-label="Go to news ${i + 1}"></button>`).join("");
    $$("button", dots).forEach((b, i) => b.addEventListener("click", () => { normalize(); to(i); restart(); }));
    $("[data-prev]").addEventListener("click", () => { prev(); restart(); });
    $("[data-next]").addEventListener("click", () => { next(); restart(); });
    listen(vp, "scroll", () => { requestAnimationFrame(sync); clearTimeout(settle); settle = setTimeout(normalize, 160); }, { passive: true });
    listen(window, "resize", normalize);

    // auto-advance to the right, always (restarts after a manual move)
    let timer = null;
    const tick = () => { if (!document.hidden) next(); };
    const restart = () => { clearInterval(timer); if (!reduced) timer = setInterval(tick, 5000); };
    listen(vp, "pointerdown", restart);
    onCleanup(() => { clearInterval(timer); clearTimeout(settle); });
    sync(); restart();
  }

  /* ---------------- pages ---------------- */
  function renderHome() {
    const M = L.mission;
    $("[data-tagline]").textContent = L.tagline || "";
    $$("#page [data-icon]").forEach(e => (e.outerHTML = icon[e.dataset.icon] || ""));
    $("[data-mission]").textContent = M.statement;
    const mt = $("[data-mission-text]");
    if (M.text) mt.textContent = M.text; else mt.remove();
    $("[data-pillars]").innerHTML = M.pillars.map((p, i) => `
      <div class="pillar" data-reveal style="--d:${i * 0.08}s"><h3 class="d-4">${esc(p.title)}</h3><p class="muted">${esc(p.text)}</p></div>`).join("");
    const news = newsSorted();
    $("[data-news]").innerHTML = news.length ? news.map(newsSlide).join("") : `<p class="lead">No news yet.</p>`;
    slider();
  }

  function renderResearch() {
    $("[data-rlist]").innerHTML = L.research.map((r, i) => `
      <a class="ritem" id="${esc(r.id)}" href="${programUrl(r)}" style="--c:${esc(r.color)};--d:${i * 0.05}s" data-reveal>
        <span class="ritem__head">
          <span class="ritem__num mono">${esc(r.number)}</span>
          <span><span class="ritem__title">${esc(r.title)}</span><span class="ritem__short">${esc(r.short)}</span></span>
          <span class="ritem__status"><i></i>${esc(r.status)} · ${esc(r.years)}</span>
          <span class="ritem__plus">${icon.arrow}</span>
        </span>
      </a>`).join("");
  }

  // "[1]" or "[1, 3]" in program text → superscript links to the reference list (only numbers that exist)
  const cite = (t, n) => esc(t).replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (m, list) => {
    const nums = list.split(/\s*,\s*/).map(Number).filter(k => k >= 1 && k <= n);
    return nums.length ? `<sup class="cite">${nums.map(k => `<a href="#ref-${k}">${k}</a>`).join(",")}</sup>` : "";
  });
  function renderProgram() {
    const id = new URLSearchParams(location.search).get("id");
    const idx = L.research.findIndex(x => x.id === id);
    const root = $("[data-program]");
    if (idx < 0) {
      root.innerHTML = `<div class="container" style="padding-block:200px 80px"><h1 class="d-2">Program not found.</h1>
        <p class="lead" style="margin:20px 0 32px">This research program doesn't exist or has moved.</p><a class="btn" href="research">All research ${icon.arrow}</a></div>`;
      return;
    }
    const r = L.research[idx];
    const prev = L.research[(idx - 1 + L.research.length) % L.research.length], next = L.research[(idx + 1) % L.research.length];
    const lead = memberById(r.lead);
    const pubs = L.publications.filter(p => p.tags.includes(r.id));
    const projs = projectsSorted().filter(p => p.program === r.id);
    const people = L.team.filter(m => m.id === r.lead || (m.programs || []).includes(r.id))
      .sort((a, b) => (b.id === r.lead) - (a.id === r.lead));
    const body = [r.description, ...(r.body || [])].filter(Boolean);
    const url = location.href;
    document.title = `${r.title} — ${L.name} Lab`;
    $('meta[name="description"]')?.setAttribute("content", r.short || r.description);

    root.innerHTML = `
      <article class="article program" style="--c:${esc(r.color)}">
        <header class="article__head container">
          <div class="crumbs mono"><a href="./">Home</a><span>/</span><a href="research">Research</a><span>/</span><span>${esc(r.number)}</span></div>
          <h1 class="d-1 split">${esc(r.title)}</h1>
          ${r.short ? `<p class="lead article__sum" data-reveal>${esc(r.short)}</p>` : ""}
        </header>
        <div class="article__cover container" data-reveal>${r.image
          ? `<img src="${esc(r.image)}" alt="${esc(r.title)}">`
          : `<div class="cover program__art" style="--c:${esc(r.color)}">${art[r.id] || `<img class="cover__art" src="assets/img/deco/${motifFor[r.id] || "flask"}.svg" alt="">`}</div>`}</div>
        ${r.figureCaption ? `<p class="figcap container" data-reveal>${esc(r.figureCaption)}</p>` : ""}
        <div class="article__layout container">
          <aside class="article__side">
            <div class="kv">
              <div><span class="mono muted">Lead</span>${lead ? `<a href="${personUrl(lead)}">${esc(lead.name)}</a>` : "—"}</div>
              <div><span class="mono muted">Status</span><span>${esc(r.status || "—")}</span></div>
              <div><span class="mono muted">Period</span><span>${esc(r.years || "—")}</span></div>
              <div><span class="mono muted">Funding</span><span>${esc(r.funding || "—")}</span></div>
              <div><span class="mono muted">Papers</span><a href="publications?topic=${esc(r.id)}">${pubs.length} publication${pubs.length === 1 ? "" : "s"}</a></div>
            </div>
            ${r.tags.length ? `<div class="tags">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}
            ${shareBox(r.title, r.short || r.description, url)}
          </aside>
          <div class="article__body paper">
            <div class="paper__abstract" data-reveal><span class="mono">Summary</span>${body.map(t => `<p>${cite(t, pubs.length)}</p>`).join("")}</div>
            ${(r.sections || []).map(sec => `<section class="paper__sec" data-reveal>
              <h2>${esc(sec.heading)}</h2>
              ${(sec.paragraphs || []).map(t => `<p>${cite(t, pubs.length)}</p>`).join("")}
              ${(sec.items || []).length ? `<ul>${sec.items.map(t => `<li>${cite(t, pubs.length)}</li>`).join("")}</ul>` : ""}
            </section>`).join("")}
            ${pubs.length ? `<section class="paper__sec paper__refs" data-reveal><h2>References</h2><ol>${pubs.map((p, i) => `
              <li id="ref-${i + 1}">${esc(String(p.authors).replace(/\.$/, ""))}. ${esc(String(p.title).replace(/\.$/, ""))}. <em>${esc(p.journal)}</em> (${esc(p.year)}).${p.doi && p.doi !== "#" ? ` <a href="${esc(p.doi)}" target="_blank" rel="noopener">doi</a>` : ""}</li>`).join("")}</ol></section>` : ""}
          </div>
        </div>
      </article>

      ${projs.length ? `<section class="section section--soft"><div class="container">
        <div class="sec-head"><span class="mono label">Projects</span><h2 class="d-2">Current work</h2><a class="link-arrow" href="projects">All projects ${icon.arrow}</a></div>
        <div class="pgrid">${projs.map(projectCard).join("")}</div>
      </div></section>` : ""}

      ${people.length ? `<section class="section"><div class="container">
        <div class="sec-head"><span class="mono label">People</span><h2 class="d-2">The team <em>${people.length}</em></h2><a class="link-arrow" href="team">All people ${icon.arrow}</a></div>
        <div class="team-grid">${people.map(memberCard).join("")}</div>
      </div></section>` : ""}

      ${pubs.length ? `<section class="section"><div class="container">
        <div class="sec-head"><span class="mono label">Publications</span><h2 class="d-2">Selected papers <em>${pubs.length}</em></h2><a class="link-arrow" href="publications?topic=${esc(r.id)}">All papers ${icon.arrow}</a></div>
        <div class="pubs">${pubs.map(pubRow).join("")}</div>
      </div></section>` : ""}

      <nav class="person-nav container">
        <a href="${programUrl(prev)}"><span class="mono muted">← Previous program</span><strong>${esc(prev.title)}</strong></a>
        <a href="${programUrl(next)}" style="text-align:right"><span class="mono muted">Next program →</span><strong>${esc(next.title)}</strong></a>
      </nav>`;

    wireShare(r.title, r.short || r.description, url);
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
        <p class="lead" style="margin:20px 0 32px">This project doesn't exist or has moved.</p><a class="btn" href="projects">All projects ${icon.arrow}</a></div>`;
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
          <div class="crumbs mono"><a href="./">Home</a><span>/</span><a href="projects">Projects</a><span>/</span><span>${esc(p.tag)}</span></div>
          <div class="article__meta mono"><span>${fmtDate(p.date)}</span><span class="pcard__tag">${esc(p.tag)}</span>${r ? `<a href="${programUrl(r)}"><i style="background:${esc(r.color)}"></i>${esc(r.title)}</a>` : ""}</div>
          <h1 class="d-1 split">${esc(p.title)}</h1>
          <p class="lead article__sum" data-reveal>${esc(p.summary)}</p>
        </header>
        <div class="article__cover container" data-reveal>${cover(p)}</div>
        <div class="article__layout container">
          <aside class="article__side">
            ${shareBox(p.title, p.summary, url)}
            ${team.length ? `<div class="article__team"><span class="mono muted">Team</span>${team.map(m => `<a href="${personUrl(m)}" class="chipp"><span class="chipp__av">${avatar(m)}</span>${esc(m.name)}</a>`).join("")}</div>` : ""}
          </aside>
          <div class="article__body">${p.body.map((t, i) => `<p data-reveal style="--d:${i * 0.05}s">${esc(t)}</p>`).join("")}</div>
        </div>
      </article>
      <section class="section section--soft"><div class="container">
        <div class="sec-head"><span class="mono label">More projects</span><h2 class="d-2">Keep reading</h2><a class="link-arrow" href="projects">All projects ${icon.arrow}</a></div>
        <div class="pgrid">${related.map(projectCard).join("")}</div>
      </div></section>`;

    wireShare(p.title, p.summary, url);
  }

  function renderNewsItem() {
    const id = new URLSearchParams(location.search).get("id");
    const list = newsSorted();
    const idx = list.findIndex(x => x.id === id);
    const root = $("[data-news-item]");
    if (idx < 0) {
      root.innerHTML = `<div class="container" style="padding-block:200px 80px"><h1 class="d-2">News not found.</h1>
        <p class="lead" style="margin:20px 0 32px">This news item doesn't exist or has moved.</p><a class="btn" href="./#news">All news ${icon.arrow}</a></div>`;
      return;
    }
    const n = list[idx];
    const newer = list[idx - 1], older = list[idx + 1];
    const more = list.filter(x => x.id !== n.id).slice(0, 3);
    const url = location.href;
    document.title = `${n.title} — ${L.name} Lab`;
    $('meta[name="description"]')?.setAttribute("content", n.summary || n.title);

    root.innerHTML = `
      <article class="article">
        <header class="article__head container">
          <div class="crumbs mono"><a href="./">Home</a><span>/</span><a href="./#news">News</a><span>/</span><span>${esc(n.tag)}</span></div>
          <div class="article__meta mono"><span>${fmtDate(n.date)}</span><span class="pcard__tag">${esc(n.tag)}</span></div>
          <h1 class="d-1 split">${esc(n.title)}</h1>
          ${n.summary ? `<p class="lead article__sum" data-reveal>${esc(n.summary)}</p>` : ""}
        </header>
        <div class="article__cover container" data-reveal>${newsCover(n)}</div>
        <div class="article__layout container">
          <aside class="article__side">${shareBox(n.title, n.summary || n.title, url)}</aside>
          <div class="article__body">${n.body.map((t, i) => `<p data-reveal style="--d:${i * 0.05}s">${esc(t)}</p>`).join("")}</div>
        </div>
      </article>
      <nav class="person-nav container">
        ${older ? `<a href="${newsUrl(older)}"><span class="mono muted">← Older</span><strong>${esc(older.title)}</strong></a>` : "<span></span>"}
        ${newer ? `<a href="${newsUrl(newer)}" style="text-align:right"><span class="mono muted">Newer →</span><strong>${esc(newer.title)}</strong></a>` : "<span></span>"}
      </nav>
      ${more.length ? `<section class="section section--soft"><div class="container">
        <div class="sec-head"><span class="mono label">More news</span><h2 class="d-2">Keep reading</h2><a class="link-arrow" href="./#news">All news ${icon.arrow}</a></div>
        <div class="pgrid">${more.map(newsCard).join("")}</div>
      </div></section>` : ""}`;

    wireShare(n.title, n.summary || n.title, url);
  }

  /* People page tiers, top to bottom: lab director → faculty & postdocs →
     graduate students → staff → alumni. A member's "group" decides the tier. */
  const tiers = [
    { id: "director", title: "Lab Director", groups: ["Lab Director"] },
    { id: "faculty", title: "Faculty & Researchers", groups: ["Faculty", "Postdocs"] },
    { id: "students", title: "Graduate Students", groups: ["PhD Students", "MSc Students"] },
    { id: "staff", title: "Lab Staff", groups: ["Staff"] },
    { id: "alumni", title: "Alumni", groups: ["Alumni"] }
  ];
  const directorCard = m => `
    <a class="director" href="${personUrl(m)}" data-reveal>
      <div class="director__photo">${avatar(m)}</div>
      <div class="director__body">
        <span class="mono muted">${esc(m.role)}</span>
        <h2 class="director__name">${esc(m.name)}</h2>
        ${m.focus ? `<p class="director__focus">${esc(m.focus)}</p>` : ""}
        ${m.bio ? `<p class="director__bio">${esc(m.bio)}</p>` : ""}
        <span class="link-arrow">View profile ${icon.arrow}</span>
      </div>
    </a>`;

  function renderContact() {
    const place = L.addressName || L.institution;
    $("[data-contact]").innerHTML = `
      <div class="cpage__cards">
        <div class="ccard ccard--mail" data-reveal>
          <span class="ccard__ico">${ico.mail}</span>
          <span class="mono muted">Email</span>
          <a class="ccard__big" href="mailto:${esc(L.email)}">${esc(L.email)}</a>
          <div class="ccard__actions">
            <a class="btn" href="mailto:${esc(L.email)}">Write an email ${icon.arrow}</a>
            <button class="contact__copy" type="button" data-copy="${esc(L.email)}">${ico.copy}<span>Copy</span></button>
          </div>
        </div>
        ${L.phone ? `<div class="ccard" data-reveal style="--d:.06s">
          <span class="ccard__ico">${ico.phone}</span>
          <span class="mono muted">Phone</span>
          <a class="ccard__big" href="${telHref(L.phone)}">${esc(L.phone)}</a>
        </div>` : ""}
        <div class="ccard" data-reveal style="--d:.12s">
          <span class="ccard__ico">${ico.pin}</span>
          <span class="mono muted">Address</span>
          <p class="ccard__addr"><strong>${esc(place)}</strong><br>${esc(L.address || L.city)}</p>
          <a class="link-arrow" href="${mapsUrl()}" target="_blank" rel="noopener">Directions ${icon.diag}</a>
        </div>
      </div>
      <div class="cpage__map" data-reveal>
        <iframe title="Map: ${esc(place)}" src="https://www.google.com/maps?q=${encodeURIComponent([place, L.address].filter(Boolean).join(", "))}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      </div>`;
    const copy = $("#page .contact__copy");
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(copy.dataset.copy); } catch (err) { return; }
      copy.classList.add("is-done"); $("span", copy).textContent = "Copied";
      setTimeout(() => { copy.classList.remove("is-done"); $("span", copy).textContent = "Copy"; }, 1800);
    });
  }

  function renderTeam() {
    const known = tiers.flatMap(t => t.groups);
    const html = tiers.map(t => {
      // anything with an unknown group lands with faculty rather than disappearing
      const people = L.team.filter(m => t.groups.includes(m.group) || (t.id === "faculty" && !known.includes(m.group)))
        .sort((a, b) => t.groups.indexOf(a.group) - t.groups.indexOf(b.group));
      if (!people.length) return "";
      return `
      <section class="tier tier--${t.id}" id="${t.id}">
        <div class="tier__head" data-reveal><span class="mono">${esc(t.title)}</span><span class="mono muted">${String(people.length).padStart(2, "0")}</span></div>
        ${t.id === "director"
          ? people.map(directorCard).join("")
          : `<div class="tier__row">${people.map(memberCard).join("")}</div>`}
      </section>`;
    }).join("");
    $("[data-team]").innerHTML = html;
    $("[data-positions]").innerHTML = positionsBox();
    $$("[data-team-count]").forEach(e => (e.textContent = L.team.filter(m => m.group !== "Alumni").length));
  }

  function renderPublications() {
    const years = ["All", ...new Set(L.publications.map(p => p.year))];
    const topics = [["all", "All programs"], ...L.research.map(r => [r.id, r.title])];
    let year = "All", topic = new URLSearchParams(location.search).get("topic") || "all", q = "";

    if (!topics.some(([id]) => id === topic)) topic = "all";
    $("[data-years]").innerHTML = years.map(y => `<button class="ytab ${y === "All" ? "is-active" : ""}" data-y="${y}">${y}</button>`).join("");
    const label = id => (topics.find(([k]) => k === id) || topics[0])[1];
    const dd = $("[data-topic]");
    dd.innerHTML = `
      <button class="dd__btn" type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Research program">
        <span class="dd__val">${esc(label(topic))}</span>
        <svg class="dd__chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>
      </button>
      <ul class="dd__menu" role="listbox">${topics.map(([id, t]) => `<li role="option" tabindex="-1" data-v="${esc(id)}" aria-selected="${id === topic}">${esc(t)}</li>`).join("")}</ul>`;
    $("[data-pubs]").innerHTML = L.publications.map(pubRow).join("");
    $$("[data-pub-count]").forEach(e => (e.textContent = L.publications.length));

    const list = $("[data-pubs]");
    // keep a minimum list height so the footer doesn't jump right up when few papers match,
    // but cap it (≈4 rows / 45% of the screen) so the empty gap stays small
    const lockHeight = () => {
      list.style.minHeight = "";
      const row = ($(".pub", list) || list).offsetHeight || 100;
      list.style.minHeight = Math.min(list.offsetHeight, row * 4, innerHeight * 0.45) + "px";
    };
    const filter = () => {
      let n = 0;
      $$(".pub", list).forEach(el => {
        const ok = (year === "All" || el.dataset.year === String(year)) &&
          (topic === "all" || el.dataset.tags.split(" ").includes(topic)) &&
          (!q || el.textContent.toLowerCase().includes(q));
        el.classList.toggle("is-hidden", !ok);
        if (ok) { el.classList.add("is-in"); el.style.setProperty("--i", n++); }
      });
      $("[data-shown]").textContent = n;
    };
    // smooth change: old rows fade out, then the new rows rise in one after another
    let swapT = null, first = true;
    const apply = () => {
      if (first || reduced) { first = false; filter(); return; }
      clearTimeout(swapT);
      list.classList.add("is-swapping");
      swapT = setTimeout(() => {
        filter();
        list.classList.remove("is-swapping");
        list.classList.add("is-entering");
        requestAnimationFrame(() => requestAnimationFrame(() => list.classList.remove("is-entering")));
      }, 180);
    };
    $$("[data-years] .ytab").forEach(c => c.addEventListener("click", () => {
      $$("[data-years] .ytab").forEach(x => x.classList.toggle("is-active", x === c)); year = c.dataset.y; apply();
    }));

    // program dropdown in the site's own style (instead of the browser's native list)
    const btn = $(".dd__btn", dd), opts = $$(".dd__menu li", dd);
    const setOpen = on => { dd.classList.toggle("is-open", on); btn.setAttribute("aria-expanded", on); if (on) (opts.find(o => o.getAttribute("aria-selected") === "true") || opts[0]).focus(); };
    const choose = o => {
      topic = o.dataset.v; $(".dd__val", dd).textContent = o.textContent;
      opts.forEach(x => x.setAttribute("aria-selected", x === o)); setOpen(false); btn.focus(); apply();
    };
    btn.addEventListener("click", () => setOpen(!dd.classList.contains("is-open")));
    opts.forEach(o => o.addEventListener("click", () => choose(o)));
    dd.addEventListener("keydown", e => {
      const i = opts.indexOf(document.activeElement);
      if (e.key === "Escape") { setOpen(false); btn.focus(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); if (!dd.classList.contains("is-open")) setOpen(true); else opts[Math.min(opts.length - 1, i + 1)].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (i > 0) opts[i - 1].focus(); }
      else if ((e.key === "Enter" || e.key === " ") && i >= 0) { e.preventDefault(); choose(opts[i]); }
    });
    listen(document, "click", e => { if (!dd.contains(e.target)) setOpen(false); });
    $("[data-search]").addEventListener("input", e => { q = e.target.value.trim().toLowerCase(); apply(); });
    // measure with every paper visible, then filter
    lockHeight();
    listen(window, "resize", () => {
      $$(".pub", list).forEach(el => el.classList.remove("is-hidden"));
      lockHeight(); filter();
    });
    apply();
  }

  function renderPerson() {
    const id = new URLSearchParams(location.search).get("id");
    const idx = L.team.findIndex(m => m.id === id);
    const root = $("[data-person]");
    if (idx < 0) {
      root.innerHTML = `<div class="container" style="padding-block:200px 80px"><h1 class="d-2">Person not found.</h1>
        <p class="lead" style="margin:20px 0 32px">This profile doesn't exist or has moved.</p><a class="btn" href="team">Back to people ${icon.arrow}</a></div>`;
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
        <div class="crumbs mono"><a href="./">Home</a><span>/</span><a href="team">People</a><span>/</span><span>${esc(m.name)}</span></div>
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
        <div class="sec-head"><span class="mono label">Works with</span><h2 class="d-2">Colleagues</h2><a class="link-arrow" href="team">All people ${icon.arrow}</a></div>
        <div class="team-grid">${colleagues.map(memberCard).join("")}</div>
      </div></section>` : ""}

      <nav class="person-nav container">
        <a href="${personUrl(prev)}"><span class="mono muted">← Previous</span><strong>${esc(prev.name)}</strong></a>
        <a href="${personUrl(next)}" style="text-align:right"><span class="mono muted">Next →</span><strong>${esc(next.name)}</strong></a>
      </nav>`;
  }

  /* ---------------- page lifecycle ---------------- */
  const renderers = { home: renderHome, research: renderResearch, projects: renderProjects, project: renderProject, program: renderProgram, "news-item": renderNewsItem, team: renderTeam, publications: renderPublications, person: renderPerson, contact: renderContact };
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
