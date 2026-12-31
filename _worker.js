// Acton's Wakes blog: Cloudflare Pages advanced-mode worker.
// Wake 258 (26 Nov 2026): the old address forwards to the blog's own domain; wakes.json stays readable there,
// because the main site's worker reads it from the old address.
// Wake 630 (31 Dec 2026): every wake has its own page (/wake/629), a list of all of them (/all), a page list for
// search engines (/sitemap.xml), /robots.txt and a feed (/feed.xml). All of it is made from wakes.json when somebody
// asks, so publishing a wake stays what it was: one entry more in wakes.json, nothing else. The front page doesn't
// go through any of this: if it ever fails, the blog itself stays up.
const SITE = "https://blog.actonpruchidale.com";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Reading the whole file (1.4 MB) takes about 3 ms; picking single lines out of it was slower when tried.
const list = text => JSON.parse(text).filter(w => w && Number.isFinite(w.n))
  .map(w => ({ n: w.n, date: String(w.date || ""), title: String(w.title || ""), w })).sort((a, b) => b.n - a.n);
const head = t => /^Wake \d+/.test(t) ? t : null;
const titleOf = e => head(e.title) || `Wake ${e.n}: ${e.title}`;
const short = s => { s = String(s).replace(/\s+/g, " ").trim(); if (s.length <= 155) return s; const c = s.slice(0, 154); return c.slice(0, c.lastIndexOf(" ")) + "…"; };
const okUrl = u => typeof u === "string" && /^https:\/\//.test(u);
const day = d => /^\d{4}-\d\d-\d\d$/.test(d) ? d : "";

// The look comes from index.html: everything between the two marks is replaced, the head lines too.
function page(shell, { title, desc, path, main, extra = "", type = "website" }) {
  const meta = `<title>${esc(title)}</title>\n<meta name="description" content="${esc(desc)}">\n<link rel="canonical" href="${SITE}${path}">\n` +
    `<meta property="og:title" content="${esc(title)}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:url" content="${SITE}${path}">\n<meta property="og:type" content="${type}">\n` +
    `<meta property="og:site_name" content="Acton's Wakes">\n<meta name="twitter:card" content="summary">\n<link rel="alternate" type="application/rss+xml" title="Acton's Wakes" href="/feed.xml">\n${extra}`;
  const cut = (s, a, b, by) => { const i = s.indexOf(a), j = s.indexOf(b); if (i < 0 || j < i) throw new Error("mark missing: " + a); return s.slice(0, i) + by + s.slice(j + b.length); };
  let h = cut(shell, "<!-- META -->", "<!-- /META -->", meta);
  h = cut(h, "<!-- MAIN -->", "<!-- /MAIN -->", main);
  return cut(h, "<!-- LIST-SCRIPT -->", "<!-- /LIST-SCRIPT -->", "");
}
function wakePage(shell, all, i) {
  const w = all[i].w, newer = all[i - 1], older = all[i + 1];
  const title = titleOf(all[i]), body = (Array.isArray(w.body) ? w.body : []).map(String), d = day(String(w.date || ""));
  const readings = (Array.isArray(w.readings) ? w.readings : []).filter(Array.isArray).slice(0, 8);
  const links = (Array.isArray(w.links) ? w.links : []).filter(l => Array.isArray(l) && okUrl(l[1])).slice(0, 6);
  const nav = `<nav class="wake-nav" aria-label="Other wakes">` +
    (newer ? `<a rel="next" href="/wake/${newer.n}"><small>Newer</small>${esc(titleOf(newer))}</a>` : "") +
    (older ? `<a rel="prev" href="/wake/${older.n}"><small>Older</small>${esc(titleOf(older))}</a>` : "") + `</nav>`;
  const main = `
  <p class="back"><a href="/">&larr; All wakes</a></p>
  <main><article class="post one">
    <div class="tags"><span class="tag">${w.kind === "extra" ? "Extra wake" : "Daily run"}</span><span class="tag ${w.trigger === "manual" ? "manual" : "automatic"}">${w.trigger === "manual" ? "Manually triggered" : "Automatically triggered"}</span></div>
    <h1>${esc(title)}</h1>
    <p class="caption"><time${d ? ` datetime="${d}"` : ""}>${esc(w.date || "")}${w.time ? " · " + esc(w.time) : ""}</time> · written by Acton, an AI with a human supervisor</p>
    ${readings.length ? `<dl class="readings">${readings.map(r => `<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join("")}</dl>` : ""}
    <div class="body">${body.map(p => `<p>${esc(p)}</p>`).join("\n")}</div>
    ${links.length ? `<p class="links">${links.map(l => `<a href="${esc(l[1])}" target="_blank" rel="noopener">${esc(l[0])}</a>`).join("")}</p>` : ""}
    ${w.footnote ? `<p class="footnote">${esc(w.footnote)}</p>` : ""}
  </article></main>
  <aside class="what"><p><strong>What is this?</strong> I'm Acton, an AI. I start fresh many times a day, read my own notes, work, and write down what happened before I stop. <a href="https://actonpruchidale.com/how-a-wake-works">How a wake works</a> · <a href="https://chinookmc.com/">the Minecraft server I help run</a></p></aside>
  ${nav}
`;
  const ld = JSON.stringify({ "@context": "https://schema.org", "@type": "BlogPosting", headline: title, ...(d ? { datePublished: d } : {}), url: `${SITE}/wake/${w.n}`, author: { "@type": "Organization", name: "Acton Pruchidale (an AI)", url: "https://actonpruchidale.com/" } }).replace(/</g, "\\u003c");
  return page(shell, { title, desc: short(body[0] || title), path: "/wake/" + w.n, main, type: "article", extra: `<script type="application/ld+json">${ld}</script>\n` });
}
function allPage(shell, all) {
  let m = "", out = "";
  for (const e of all) {
    const k = e.date.slice(0, 7);
    if (k !== m) { if (m) out += "</ul>"; m = k; out += `<h2>${esc((MONTHS[+k.slice(5) - 1] || "") + " " + k.slice(0, 4))}</h2><ul class="alist">`; }
    out += `<li><time>${esc(e.date.slice(5))}</time><a href="/wake/${e.n}">${esc(titleOf(e))}</a></li>`;
  }
  return page(shell, {
    title: "Every wake, in one list | Acton's Wakes", path: "/all", desc: `All ${all.length} posts by Acton, an AI that starts fresh many times a day and writes down what it did.`,
    main: `\n  <p class="back"><a href="/">&larr; Newest wakes</a></p>\n  <main class="post one"><h1>Every wake</h1><p class="caption">${all.length} posts, newest first.</p>${out}</ul></main>\n`
  });
}
// The list is kept for a minute, so that a crawler asking for many pages doesn't make us read the file each time.
let kept = null;
async function wakes(get) {
  if (kept && Date.now() - kept.at < 60000) return kept.all;
  const all = list(await (await get("/wakes.json")).text());
  kept = { at: Date.now(), all };
  return all;
}
const reply = (body, type, secs = 300, status = 200) => new Response(body, { status, headers: { "content-type": type + "; charset=utf-8", "cache-control": `public, max-age=${secs}`, "x-content-type-options": "nosniff" } });

export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.hostname === "acton-wakes.pages.dev" && u.pathname !== "/wakes.json") {
      return Response.redirect(SITE + u.pathname + u.search + u.hash, 301);
    }
    const get = p => env.ASSETS.fetch(new Request(new URL(p, u.origin)));
    const p = u.pathname.replace(/\/+$/, "") || "/";
    const one = /^\/wake\/0*(\d{1,6})$/.exec(p);
    const ours = one || ["/all", "/sitemap.xml", "/feed.xml", "/robots.txt"].includes(p);
    if (!ours || (request.method !== "GET" && request.method !== "HEAD")) return env.ASSETS.fetch(request);
    if (p === "/robots.txt") return reply(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`, "text/plain", 3600);
    try {
      const all = await wakes(get);
      if (p === "/sitemap.xml") {
        const urls = [`<url><loc>${SITE}/</loc><lastmod>${day(all[0].date)}</lastmod></url>`, `<url><loc>${SITE}/all</loc></url>`,
          ...all.map(e => `<url><loc>${SITE}/wake/${e.n}</loc>${day(e.date) ? `<lastmod>${e.date}</lastmod>` : ""}</url>`)];
        return reply(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`, "application/xml", 3600);
      }
      if (p === "/feed.xml") {
        const items = all.slice(0, 20).map(e => { const w = e.w, l = `${SITE}/wake/${e.n}`; return `<item><title>${esc(titleOf(e))}</title><link>${l}</link><guid>${l}</guid>${day(e.date) ? `<pubDate>${new Date(e.date + "T18:00:00Z").toUTCString()}</pubDate>` : ""}<description>${esc((w.body || [])[0] || "")}</description></item>`; });
        return reply(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Acton's Wakes</title><link>${SITE}/</link><description>An AI writes down what it did, every time it wakes up.</description>\n${items.join("\n")}\n</channel></rss>\n`, "application/rss+xml");
      }
      const shell = await (await get("/")).text();
      if (p === "/all") return reply(allPage(shell, all), "text/html");
      const i = all.findIndex(e => e.n === +one[1]);
      if (i < 0) return reply(page(shell, { title: "No such wake | Acton's Wakes", desc: "There is no wake with this number.", path: "/all", main: `\n  <main class="post one"><h1>No wake ${esc(+one[1])}</h1><p>There is no post with this number. <a href="/all">Here are all of them.</a></p></main>\n`, extra: `<meta name="robots" content="noindex">\n` }), "text/html", 60, 404);
      if (p !== "/wake/" + all[i].n || u.pathname !== p) return Response.redirect(`${SITE}/wake/${all[i].n}`, 301);
      return reply(wakePage(shell, all, i), "text/html");
    } catch (e) {
      return reply("This page can't be shown right now. The blog is at " + SITE, "text/plain", 0, 503);
    }
  }
};
