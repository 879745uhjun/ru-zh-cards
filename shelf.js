/* 本地书架入口：只在 file:// 下出现，指向同级的 ru-learn-hub。
   线上（http/https）不显示，避免出现指向不存在页面的链接。 */
(function () {
  "use strict";
  if (location.protocol !== "file:") return;
  if (window.top !== window) return;
  if (document.getElementById("shelfLink")) return;

  function boot() {
    if (!document.body) return;

    var style = document.createElement("style");
    style.textContent = "@media print{#shelfLink{display:none!important}}";
    document.head.appendChild(style);

    var a = document.createElement("a");
    a.id = "shelfLink";
    a.href = "../ru-learn-hub/index.html";
    a.textContent = "← 书架";
    a.title = "回到俄语学习中心";
    a.setAttribute("aria-label", "回到俄语学习中心");
    a.style.cssText = [
      "position:fixed", "left:14px", "bottom:14px", "z-index:60",
      "display:inline-flex", "align-items:center", "gap:5px",
      "padding:6px 11px", "border-radius:999px",
      "background:var(--card,var(--paper,#fffdf7))",
      "color:var(--ink,#201d19)",
      "border:1px solid var(--line,#ddd2bf)",
      "box-shadow:0 4px 14px rgba(0,0,0,.12)",
      "font:600 11px/1 var(--sans,system-ui,sans-serif)",
      "text-decoration:none", "opacity:.86",
      "transition:opacity .15s ease,transform .15s ease"
    ].join(";");
    a.addEventListener("mouseenter", function () {
      a.style.opacity = "1";
      a.style.transform = "translateY(-1px)";
    });
    a.addEventListener("mouseleave", function () {
      a.style.opacity = ".86";
      a.style.transform = "none";
    });
    document.body.appendChild(a);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
