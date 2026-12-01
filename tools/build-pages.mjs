// Builds the published site into an output folder (default: _site).
//
// - Copies the website files.
// - Creates a real page for every blog post at blog/<slug>.html, with its own
//   title, description, social-preview tags and the full post text, so search
//   engines can index each post and LinkedIn/WhatsApp show proper previews.
// - Creates sitemap.xml and robots.txt.
//
// Blog posts are read from the BLOGS list in index.html, so index.html stays the
// only file you edit. GitHub Actions runs this on every push (see
// .github/workflows/deploy.yml). To try it locally: node tools/build-pages.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { buildKnowledge } from "./build-knowledge.mjs";

const SITE_URL = "https://rksasikumar.com";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.resolve(ROOT, process.argv[2] || "_site");
const COPY = ["index.html", "resume.pdf", "CNAME", "favicon.ico", "images", "videos"];

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

// ---------- read the blog posts from index.html ----------
const start = html.indexOf("const BLOGS = [");
const end = html.indexOf("\n];", start);
if (start < 0 || end < 0) throw new Error("Could not find the BLOGS list in index.html");
const BLOGS = vm.runInNewContext("(" + html.slice(start + "const BLOGS = ".length, end + 2) + ")");
const posts = [...BLOGS].sort((a, b) => b.start.localeCompare(a.start));
for (const b of posts) {
  if (!b.slug || !/^[a-z0-9-]+$/.test(b.slug)) throw new Error(`Post "${b.title}" needs a slug of lowercase words and hyphens`);
}
if (new Set(posts.map(b => b.slug)).size !== posts.length) throw new Error("Two posts share the same slug");

// ---------- section titles and descriptions (PAGE_META in index.html) ----------
const metaStart = html.indexOf("const PAGE_META = {");
const metaEnd = html.indexOf("\n};", metaStart);
if (metaStart < 0 || metaEnd < 0) throw new Error("Could not find PAGE_META in index.html");
const PAGE_META = vm.runInNewContext("(" + html.slice(metaStart + "const PAGE_META = ".length, metaEnd + 2) + ")");
const SECTIONS = ["about", "services", "blogs", "gallery", "contact"];
for (const s of SECTIONS) if (!PAGE_META[s]) throw new Error("PAGE_META is missing " + s);

// ---------- pieces reused from index.html ----------
const pick = (re, what) => { const m = html.match(re); if (!m) throw new Error("Could not find " + what); return m[0]; };
const style = pick(/<style>[\s\S]*?<\/style>/, "<style>");
const fonts = pick(/<link rel="preconnect"[\s\S]*?rel="stylesheet" \/>/, "font links");
const siteName = pick(/<title>[^<]*<\/title>/, "<title>").replace(/<\/?title>/g, "").split(" · ")[0];
// Section links (#home, #about, ...) become clean addresses (/, /about/, ...)
const cleanLinks = s => s
  .replace(/href="#home"/g, 'href="/"')
  .replace(/href="#(about|services|blogs|gallery|contact)"/g, 'href="/$1/"')
  .replace(/href="resume\.pdf"/g, 'href="/resume.pdf"');
const header = cleanLinks(pick(/<header class="nav"[^>]*>[\s\S]*?<\/header>/, "header"))
  .replace('data-page="blogs"', 'data-page="blogs" class="active"');
const footer = cleanLinks(pick(/<footer>[\s\S]*?<\/footer>/, "footer"))
  .replace('<span id="year"></span>', String(new Date().getFullYear()));

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const block = x => {
  if (typeof x === "string") return `<p>${esc(x)}</p>`;
  if (x.h) return `<h2>${esc(x.h)}</h2>`;
  if (x.list) return `<ul>${x.list.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
  if (x.steps) return `<ol class="steps">${x.steps.map(i => `<li>${esc(i)}</li>`).join("")}</ol>`;
  if (x.quote) return `<blockquote>${esc(x.quote)}</blockquote>`;
  if (x.video || x.youtube) {
    const cap = x.caption ? `<figcaption>${esc(x.caption)}</figcaption>` : "";
    if (x.youtube) return `<figure class="vid"><div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.youtube)}" title="${esc(x.caption || "Video")}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>${cap}</figure>`;
    return `<figure class="vid"><video src="../${esc(x.video)}"${x.poster ? ` poster="../${esc(x.poster)}"` : ""} controls playsinline preload="metadata"></video>${cap}</figure>`;
  }
  return "";
};
const shared = pick(/<script id="v2-shared">[\s\S]*?<\/script>/, "the shared V2 script");
// Estimated reading time in minutes (same as readMins in index.html)
function readMins(b) {
  const parts = [b.summary, b.challenge, b.outcome, ...(b.actions || [])];
  (b.body || []).forEach(x => typeof x === "string" ? parts.push(x) : parts.push(x.h, x.quote, x.caption, ...(x.list || []), ...(x.steps || [])));
  return Math.max(1, Math.round(parts.filter(Boolean).join(" ").split(/\s+/).length / 220));
}
// Ctrl+K search items on blog pages
const cmdkItems = [
  ...[["/", "Home", "🏠"], ["/about/", "About Me", "👤"], ["/services/", "Services", "🧭"], ["/blogs/", "Blogs", "📝"], ["/gallery/", "Gallery", "🖼️"], ["/contact/", "Contact", "✉️"]]
    .map(([href, label, icon]) => ({ group: "Pages", label, icon, href, keywords: label === "Services" ? "work with me hire consulting" : "" })),
  { group: "Actions", label: "Download résumé (PDF)", icon: "📄", href: "/resume.pdf", download: "Ramakrishnann_Sasikumar_Resume.pdf", keywords: "resume cv" },
  { group: "Actions", label: "Email me", hint: "rk@rksasikumar.com", icon: "📧", href: "mailto:rk@rksasikumar.com" },
  { group: "Actions", label: "Chat on WhatsApp", icon: "💚", href: "https://wa.me/919600474973", ext: true },
  { group: "Actions", label: "LinkedIn profile", icon: "💼", href: "https://www.linkedin.com/in/ramakrishnann-sasikumar-1301ab240", ext: true },
  { group: "Actions", label: "Toggle dark mode", icon: "🌓", action: "theme", keywords: "theme light night" },
  ...posts.map(p => ({ group: "Blog posts", label: p.title, hint: `${p.category} · ${p.period}`, icon: p.icon || "📝", href: `/blog/${p.slug}.html`, keywords: [p.tag, ...(p.tech || [])].join(" ") })),
];
const HUE = { "Career": 221, "AI & Agents": 250, "Life": 200, "Travel": 190 };

// Up to three related posts: same category first, then shared technologies
function relatedHtml(b) {
  const tech = new Set((b.tech || []).map(t => t.toLowerCase()));
  const scored = posts.filter(p => p !== b).map(p => ({
    p,
    score: (p.category === b.category ? 3 : 0) + (p.tech || []).filter(t => tech.has(t.toLowerCase())).length,
  })).filter(x => x.score > 0).sort((x, y) => y.score - x.score || y.p.start.localeCompare(x.p.start)).slice(0, 3);
  if (!scored.length) return "";
  return `<section class="related"><h2>Related posts</h2><div class="related-list">${scored.map(({ p }) =>
    `<a class="card related-item tilt" href="${p.slug}.html">${p.image ? `<img src="../${esc(p.image)}" alt="${esc(p.title)}" loading="lazy" decoding="async">` : ""}<span><small>${esc(p.category)} · ${esc(p.period)}</small>${esc(p.title)}</span></a>`).join("")}</div></section>`;
}

function postPage(b, newer, older) {
  const url = `${SITE_URL}/blog/${b.slug}.html`;
  const image = `${SITE_URL}/${b.image || "images/social-card.jpg"}`;
  const title = `${b.title} · ${siteName}`;
  const hue = HUE[b.category] ?? 221;
  const ph = `<div class="hero-ph" style="background:linear-gradient(135deg,hsl(${hue} 80% 55%),hsl(${hue + 10} 85% 25%))">${b.icon || "📝"}</div>`;
  const cover = b.image
    ? `<img class="hero-img" src="../${esc(b.image)}" alt="${esc(b.title)}" fetchpriority="high">${b.credit ? `<div class="credit">${/^(illustration|screenshot)/i.test(b.credit) ? "" : "Photo: "}${esc(b.credit)}</div>` : ""}`
    : ph;
  const story = b.challenge
    ? `<h2>The challenge</h2><p>${esc(b.challenge)}</p>
    <h2>What we did</h2><ul>${b.actions.map(a => `<li>${esc(a)}</li>`).join("")}</ul>
    <h2>The result</h2><p class="outcome">${esc(b.outcome)}</p>`
    : `<div style="margin-top:22px">${(b.body || []).map(block).join("")}</div>`;
  const t = encodeURIComponent(b.title), l = encodeURIComponent(url);
  const ld = {
    "@context": "https://schema.org", "@type": "BlogPosting",
    headline: b.title, description: b.summary, image, url,
    datePublished: b.start.length === 7 ? b.start + "-01" : b.start,
    author: { "@type": "Person", "@id": SITE_URL + "/#person", name: siteName, url: SITE_URL + "/" }
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(b.summary)}" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="${esc(siteName)}" />
<meta property="og:title" content="${esc(b.title)}" />
<meta property="og:description" content="${esc(b.summary)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${image}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(b.title)}" />
<meta name="twitter:description" content="${esc(b.summary)}" />
<meta name="twitter:image" content="${image}" />
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
${fonts}
<link rel="icon" href="/favicon.ico?v=2" sizes="any" />
<link rel="icon" type="image/png" sizes="32x32" href="/images/favicon-32.png?v=2" />
<link rel="apple-touch-icon" href="/images/apple-touch-icon.png?v=2" />
<meta name="theme-color" content="#0b2e6f" />
${style}
<style>
  .related { margin-top: 36px; }
  .related h2 { font-size: 1.2rem; margin: 0 0 14px; color: var(--text); }
  .related-list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  .related-item { display: flex; flex-direction: column; overflow: hidden; color: var(--text); font-weight: 600; font-size: .92rem; line-height: 1.4; }
  .related-item:hover { border-color: var(--accent); text-decoration: none; }
  .related-item img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; display: block; }
  .related-item span { padding: 12px 14px 14px; }
  .related-item small { display: block; color: var(--accent); font-weight: 600; font-size: .76rem; margin-bottom: 4px; }
  @media (max-width: 700px) { .related-list { grid-template-columns: 1fr; } }
</style>
</head>
<body>
${header}
<main class="container">
  <section class="page active" id="post"><article class="article">
    <a class="back-link" href="/blogs/">← All blogs</a>
    ${cover}
    <div class="pm-meta">${esc(b.period)} · ${esc(b.category)}${b.tag ? " · " + esc(b.tag) : ""} · ${readMins(b)} min read</div>
    <h1>${esc(b.title)}</h1>
    ${b.client ? `<div class="pm-client">${esc(b.client)}</div>` : ""}
    ${b.result ? `<div class="lead-result">📊 ${esc(b.result)}</div>` : ""}
    ${b.tech ? `<div class="chips" style="margin-top:12px">${b.tech.map(x => `<span class="chip">${esc(x)}</span>`).join("")}</div>` : ""}
    ${story}
    <div class="card share">
      <b>Share this post</b>
      <button type="button" id="copyLink">🔗 Copy link</button>
      <a href="https://www.linkedin.com/sharing/share-offsite/?url=${l}" target="_blank" rel="noopener">💼 LinkedIn</a>
      <a href="https://wa.me/?text=${t}%20${l}" target="_blank" rel="noopener">💬 WhatsApp</a>
      <a href="mailto:?subject=${t}&body=${t}%0A${l}">✉️ Email</a>
    </div>
    ${relatedHtml(b)}
    <nav class="post-nav">
      ${newer ? `<a class="card" href="${newer.slug}.html"><small>← Newer post</small>${esc(newer.title)}</a>` : ""}
      ${older ? `<a class="card next" href="${older.slug}.html"><small>Older post →</small>${esc(older.title)}</a>` : ""}
    </nav>
  </article></section>
</main>
${footer}
<div class="toast" id="toast"></div>
<script>
(function () {
  var root = document.documentElement;
  try { var t = localStorage.getItem("theme"); if (t) root.dataset.theme = t; } catch (e) {}
  document.getElementById("themeBtn").onclick = function () {
    var cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    var next = cur === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) {}
  };
  document.getElementById("menuBtn").onclick = function () { document.getElementById("navLinks").classList.toggle("open"); };
  document.addEventListener("click", function (e) {
    if (!e.target.closest("[data-top]")) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
  var url = ${JSON.stringify(url)};
  document.getElementById("copyLink").onclick = function () {
    function done() { var t = document.getElementById("toast"); t.textContent = "Link copied"; t.classList.add("show"); setTimeout(function () { t.classList.remove("show"); }, 3000); }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { prompt("Copy this link:", url); });
    else prompt("Copy this link:", url);
  };
})();
window.CMDK_ITEMS = ${JSON.stringify(cmdkItems).replace(/</g, "\\u003c")};
</script>
${shared}
</body>
</html>
`;
}

// ---------- write the site ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "blog"), { recursive: true });
for (const f of COPY) {
  const src = path.join(ROOT, f);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(OUT, f), { recursive: true });
}
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

// The published pages: home plus one per section, each opening on its own section with its
// own title, description, canonical address and link preview. Links use clean addresses.
const flag = "const STATIC_POSTS = false;";
if (!html.includes(flag)) throw new Error("index.html is missing: " + flag);
const homeDescription = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
function sectionPage(section) {
  const isHome = section === "home";
  const title = isHome ? pick(/<title>[^<]*<\/title>/, "<title>").replace(/<\/?title>/g, "") : `${PAGE_META[section].title} · ${siteName}`;
  const description = isHome ? homeDescription : PAGE_META[section].description;
  const url = isHome ? `${SITE_URL}/` : `${SITE_URL}/${section}/`;
  const image = `${SITE_URL}/images/social-card.jpg`;
  const homeTitle = pick(/<title>[^<]*<\/title>/, "<title>").replace(/<\/?title>/g, "");
  const head = `<base href="/" />
<meta name="home-title" content="${esc(homeTitle)}" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="${isHome ? "profile" : "website"}" />
<meta property="og:site_name" content="${esc(siteName)}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${image}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="627" />
<meta property="og:image:alt" content="${esc(siteName)}: Program Manager, MuleSoft, Salesforce and ERP" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${image}" />`;
  let page = cleanLinks(html.replace(flag, "const STATIC_POSTS = true;"))
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(description)}" />`)
    .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n${head}`);
  // Open on the right section straight away, before any script runs
  const from = `<section class="page" id="${section}">`;
  if (!page.includes(from)) throw new Error("Could not find the " + section + " section");
  page = page.replace(from, `<section class="page active" id="${section}">`);
  return page;
}
fs.writeFileSync(path.join(OUT, "index.html"), sectionPage("home"));
fs.writeFileSync(path.join(OUT, "404.html"), sectionPage("home").replace(/<link rel="canonical"[^>]*>\n/, ""));
for (const s of SECTIONS) {
  fs.mkdirSync(path.join(OUT, s), { recursive: true });
  fs.writeFileSync(path.join(OUT, s, "index.html"), sectionPage(s));
}

posts.forEach((b, k) => {
  fs.writeFileSync(path.join(OUT, "blog", `${b.slug}.html`), postPage(b, posts[k - 1], posts[k + 1]));
});

// ---------- V4 design preview ----------
// The v4/ folder holds a separate design (home.html, theme.css, v4.js). It is built from the same
// index.html, so all content stays in one place, and published at /v4/. It is not linked from the
// site, not in the sitemap and marked noindex, so V2 stays the public design.
const v4Dir = path.join(ROOT, "v4");
if (fs.existsSync(path.join(v4Dir, "home.html"))) {
  const read = f => fs.readFileSync(path.join(v4Dir, f), "utf8");
  const homeFrom = html.indexOf('  <section class="page" id="home">');
  const homeTo = html.indexOf("  <!-- ===================== ABOUT");
  if (homeFrom < 0 || homeTo < 0) throw new Error("Could not find the Home section for V4");
  const swap = (s, from, to) => { if (!s.includes(from)) throw new Error("V4: could not find " + from.slice(0, 50)); return s.replace(from, to); };
  let v4 = html.slice(0, homeFrom) + read("home.html") + html.slice(homeTo);
  v4 = swap(v4, '<html lang="en">', '<html lang="en" data-theme="dark">');
  v4 = swap(v4, '<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n<base href="/" />\n<meta name="robots" content="noindex, nofollow" />');
  v4 = v4.replace(/<title>[^<]*<\/title>/, "<title>Ramakrishnann Sasikumar · Program Manager (V4 preview)</title>");
  v4 = swap(v4, "family=Inter:wght@400;500;600", "family=Inter:wght@400;500;600&family=Poppins:wght@200;300;400;500");
  v4 = swap(v4, '.process li, .g-item, .related";', '.process li, .g-item, .related, .v4-reveal";');
  v4 = swap(v4, "</style>\n</head>", "</style>\n<style>\n" + read("theme.css") + "</style>\n</head>");
  v4 = swap(v4, "</script>\n</body>", "</script>\n<script>\n" + read("v4.js") + "</script>\n</body>");
  fs.mkdirSync(path.join(OUT, "v4"), { recursive: true });
  fs.writeFileSync(path.join(OUT, "v4", "index.html"), v4);
}

const today = new Date().toISOString().slice(0, 10);
const urls = [`${SITE_URL}/`, ...SECTIONS.map(s => `${SITE_URL}/${s}/`), ...posts.map(b => `${SITE_URL}/blog/${b.slug}.html`)];
fs.writeFileSync(path.join(OUT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(u => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join("\n") + `\n</urlset>\n`);
// llms.txt: a short guide to this site for AI search tools
fs.writeFileSync(path.join(OUT, "llms.txt"), [
  `# ${siteName}`,
  "",
  `> ${homeDescription}`,
  "",
  "Personal website of Ramakrishnann Sasikumar: experience, case studies from MuleSoft, Salesforce and ERP programmes, and writing on AI agents in delivery. Contact: rk@rksasikumar.com.",
  "",
  "## Pages",
  `- [Home](${SITE_URL}/): overview and headline achievements`,
  ...SECTIONS.map(s => `- [${PAGE_META[s].title}](${SITE_URL}/${s}/): ${PAGE_META[s].description}`),
  `- [Résumé (PDF)](${SITE_URL}/resume.pdf)`,
  "",
  "## Blog posts",
  ...posts.map(b => `- [${b.title}](${SITE_URL}/blog/${b.slug}.html): ${b.summary}`),
  "",
].join("\n"));

// Knowledge for the chat assistant (read live by the Worker in worker/)
fs.writeFileSync(path.join(OUT, "chat-knowledge.txt"), buildKnowledge(html));
fs.writeFileSync(path.join(OUT, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /v4/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

console.log(`Built ${posts.length} blog pages, sitemap.xml and robots.txt into ${path.relative(ROOT, OUT) || "."}`);
