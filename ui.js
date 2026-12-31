(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const make = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html) e.innerHTML = html;
    return e;
  };

  document.head.appendChild(make("style", "", `
:root{--line:#2b3150;--gold-light:#ffb4a2;--gold:#ff6b57;--muted:#a9afc9;--txt:#f4f1ea}
body{background:radial-gradient(circle at 50% -10%,#2a2350,#0c0e1a 55%) fixed;min-height:100vh}
.wrap{max-width:620px;padding-bottom:40px}.hero,.foot,.tag{display:none}.grid{display:block}
.card{background:#141829;border-radius:24px;box-shadow:none;margin-top:16px}
.mark{border-radius:50%;border-color:#ff6b57}
input,select,textarea,.output,.drop{background:#0e1120;border-color:#343b60}
.btn,.btn.alt{border-radius:999px;box-shadow:none;border:0;background:#242a47;color:#f4f1ea}
.btn:not(.alt){background:#ff6b57;color:#160b09}
.screen{display:none}.screen.on{display:block;animation:in .25s}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
.steps{display:flex;gap:6px;margin-top:16px}
.steps i{flex:1;height:5px;border-radius:9px;background:#242a47}.steps i.on{background:#ff6b57}
.nav{display:flex;gap:8px;margin-top:14px}.nav .btn{flex:1;min-height:50px}
.air{text-align:center;padding:48px 0 24px}
.air div{width:120px;height:120px;margin:auto;border-radius:50%;background:#ff6b57;box-shadow:0 0 0 16px #ff6b5722,0 0 0 34px #ff6b5710;display:grid;place-items:center;font-size:52px}
.air h1{margin:52px 0 8px}
.home .btn{display:block;width:100%;min-height:54px;margin-top:10px}
#status{margin-top:14px;text-align:center}
@media(prefers-reduced-motion:reduce){.screen.on{animation:none}}
`));

  const cards = document.querySelectorAll(".card");
  const [content, setup, episode, clone] = cards;
  const grid = document.querySelector(".grid");
  const steps = ["content", "setup", "script", "studio"];
  const bar = make("div", "steps", "<i></i><i></i><i></i><i></i>");
  grid.before(bar);

  const screens = {};
  ["home", "content", "setup", "script", "studio", "clone", "settings"].forEach(n => {
    screens[n] = make("div", "screen");
    grid.appendChild(screens[n]);
  });
  const go = name => { location.hash = name; };

  const button = (text, to, alt, guard) => {
    const b = make("button", alt ? "btn alt" : "btn", text);
    b.type = "button";
    b.onclick = () => { if (!guard || guard()) go(to); };
    return b;
  };
  const nav = (screen, ...buttons) => {
    const n = make("div", "nav");
    n.append(...buttons);
    screens[screen].appendChild(n);
  };

  screens.home.className += " home";
  screens.home.append(
    make("div", "air", "<div>🎙️</div><h1>محاضرتك صارت حلقة</h1><p class='muted'>أربع خطوات وتسمعها بلهجتك</p>"),
    button("حلقة جديدة", "content"),
    button("استنساخ الصوت", "clone", true),
    button("الإعدادات", "settings", true)
  );

  const script = make("section", "card", "<h2>نص الحلقة</h2>");
  script.append($("out"), $("txt"));
  const settings = make("section", "card", "<h2>الإعدادات</h2>");
  settings.append($("apikey").closest(".field"));

  content.querySelector("h2").textContent = "أضف محتواك";
  setup.querySelector("h2").textContent = "جهّز الحلقة";
  episode.querySelector("h2").textContent = "الاستوديو";
  clone.querySelector("summary h2").textContent = "استنساخ الصوت";
  clone.querySelector("details").open = true;

  screens.content.appendChild(content);
  screens.setup.appendChild(setup);
  screens.script.appendChild(script);
  screens.studio.appendChild(episode);
  screens.clone.appendChild(clone);
  screens.settings.appendChild(settings);
  grid.after($("status"));

  const hasText = () => {
    if ($("src").value.trim()) return true;
    $("status").textContent = "الصق النص أو استخرجه من الملف أولًا.";
    return false;
  };
  const hasDraft = () => {
    if (!$("play").disabled) return true;
    $("status").textContent = "ولّد نص الحلقة أولًا.";
    return false;
  };

  nav("content", button("الرئيسية", "home", true), button("التالي", "setup", false, hasText));
  nav("setup", button("رجوع", "content", true), button("الإعدادات", "settings", true));
  nav("script", button("رجوع", "setup", true), button("حوّله لصوت", "studio", false, hasDraft));
  nav("studio", button("النص", "script", true), button("الرئيسية", "home", true));
  nav("clone", button("الرئيسية", "home", true));
  const back = make("button", "btn", "تم");
  back.type = "button";
  back.onclick = () => history.back();
  nav("settings", back);

  function show() {
    const name = screens[location.hash.slice(1)] ? location.hash.slice(1) : "home";
    Object.keys(screens).forEach(k => screens[k].classList.toggle("on", k === name));
    const i = steps.indexOf(name);
    bar.style.display = i < 0 ? "none" : "flex";
    [...bar.children].forEach((s, n) => s.classList.toggle("on", n <= i));
    $("status").style.display = name === "home" ? "none" : "block";
    scrollTo(0, 0);
  }
  addEventListener("hashchange", show);
  show();

  // ينتقل لشاشة النص أول ما يجهز
  new MutationObserver(() => go("script")).observe($("out"), { childList: true });

  // لو المفتاح ناقص يفتح الإعدادات
  ["smart", "episode", "transcribe"].forEach(id =>
    $(id).addEventListener("click", () => {
      if (!$("apikey").value.trim()) go("settings");
    })
  );
})();
