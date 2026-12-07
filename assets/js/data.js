/* =========================================================================
   LAB DATA LOADER
   İçerik artık content/*.json dosyalarında. Bu dosyalar /admin paneli
   (Sveltia CMS) üzerinden düzenlenir; elle düzenlemek de mümkün.
   Bu script JSON'ları yükleyip window.LAB nesnesini oluşturur ve
   window.LAB_READY promise'ini çözer (main.js bunu bekler).
   ========================================================================= */
(function () {
  const files = ["site", "research", "team", "publications", "projects", "news"];
  const load = name =>
    fetch(`content/${name}.json`, { cache: "no-cache" }).then(r => {
      if (!r.ok) throw new Error(`content/${name}.json: ${r.status}`);
      return r.json();
    });
  const arr = v => (Array.isArray(v) ? v : []);

  window.LAB_READY = Promise.all(files.map(load)).then(([site, research, team, publications, projects, news]) => {
    // CMS boş bırakılan alanları hiç yazmayabilir: listeleri her zaman dizi yap
    const lab = {
      ...site,
      stats: arr(site.stats),
      keywords: arr(site.keywords),
      positions: arr(site.positions),
      partners: arr(site.partners),
      mission: { statement: "", ...site.mission, pillars: arr(site.mission?.pillars) },
      now: { updated: "", summary: "", ...site.now, items: arr(site.now?.items) },
      research: arr(research.programs).map(r => ({ ...r, tags: arr(r.tags), body: arr(r.body) })),
      team: arr(team.members).map(m => ({ ...m, programs: arr(m.programs), education: arr(m.education) })),
      publications: arr(publications.publications).map(p => ({ ...p, tags: arr(p.tags) })),
      projects: arr(projects.projects).map(p => ({ ...p, body: arr(p.body), team: arr(p.team) })),
      news: arr(news.news).map(n => ({ ...n, body: arr(n.body) }))
    };
    window.LAB = lab;
    return lab;
  });
})();
