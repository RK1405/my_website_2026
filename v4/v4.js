// V4 preview: hash links stay inside this page (the page has <base href="/">), and the latest posts fill in.
document.addEventListener("click", e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.hasAttribute("data-top") || e.defaultPrevented) return;
  const h = a.getAttribute("href");
  if (h === "#") return;
  e.preventDefault();
  location.hash = h;
}, true);
(function v4Posts() {
  const el = document.getElementById("v4Posts");
  if (!el) return;
  el.innerHTML = [...BLOGS].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 3).map(b => `
    <a class="v4-post v4-reveal" href="${postHref(b.slug)}">
      ${b.image ? `<img src="${esc(b.image)}" alt="" loading="lazy" decoding="async">` : `<div class="v4-ph">${b.icon || "📝"}</div>`}
      <small>${esc(b.category)} · ${esc(b.period)} · ${readMins(b)} min read</small>
      <h3>${esc(b.title)}</h3>
    </a>`).join("");
})();
