/* The Eco-Crisis Lifeline 2.0 — UI */
(function () {
  "use strict";
  const C = window.LifelineChecker;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  // dictionary for the spelling check (loaded in the background)
  fetch("data/words.txt").then(r => r.ok ? r.text() : "").then(t => { if (t) C.setDictionary(t.split("\n")); }).catch(() => {});

  // ---------------- tabs ----------------
  function showRoom(id) {
    ["check", "speak"].forEach(r => {
      $("#tab-" + r).setAttribute("aria-selected", String(r === id));
      $("#room-" + r).classList.toggle("hidden", r !== id);
    });
    if (id === "speak") renderItems();
  }
  $("#tab-check").onclick = () => showRoom("check");
  $("#tab-speak").onclick = () => showRoom("speak");

  // ---------------- CHECK ROOM ----------------
  const ZONE_INFO = {
    SAFE: { pos: "12.5%", title: "🛡️ SAFE ZONE · ประโยคถูกต้อง", tip: "" },
    WARNING: { pos: "37.5%", title: "⚠️ WARNING ZONE · มีจุดเล็กต้องแก้", tip: "โครงสร้างหลักถูกแล้ว เหลือจุดเล็ก ๆ" },
    CRITICAL: { pos: "62.5%", title: "🚨 CRITICAL ZONE · โครงสร้างสำคัญผิด", tip: "มีส่วนสำคัญของโครงสร้าง Type 1 / Type 2 ที่ยังไม่ถูก" },
    CRISIS: { pos: "87.5%", title: "☠️ CRISIS ZONE · ประโยคยังไม่ครบ", tip: "ประโยคยังขาดส่วนสำคัญ" }
  };
  let state = store.get("lifeline-state", { score: 0, passed: 0 });
  let attempt = 0;
  function saveState() { store.set("lifeline-state", state); }
  function updateStats() { $("#score").textContent = state.score; $("#attempt").textContent = attempt; $("#passed").textContent = state.passed; }
  function moveTurtle(zone) { $("#turtle").style.left = ZONE_INFO[zone].pos; }

  function highlight(r) {
    let html = esc(r.original);
    const marked = new Set();
    r.errors.forEach(e => {
      if (!e.word || marked.has(e.word.toLowerCase()) || e.code === "CAP1") return;
      marked.add(e.word.toLowerCase());
      const re = new RegExp("(^|[^A-Za-z'])(" + e.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?=[^A-Za-z']|$)", "i");
      html = html.replace(re, '$1<span class="bad">$2</span>');
    });
    return html;
  }
  function hintsHTML(r) {
    const seen = new Set(); const items = [];
    r.errors.forEach(e => { if (!seen.has(e.hint)) { seen.add(e.hint); items.push(e.hint); } });
    return "<ul>" + items.map(h => `<li>${esc(h)}</li>`).join("") + "</ul>";
  }
  function detailHTML(r) {
    const items = r.errors.map(e => {
      const fix = e.fix ? ` → <span class="fix">${esc(e.fix)}</span>` : "";
      const w = e.word ? ` <b>“${esc(e.word)}”</b>${fix}` : "";
      return `<li>${esc(e.message)}${w}</li>`;
    }).join("");
    const model = r.corrected ? `<div class="model">✅ ตัวอย่างที่ถูกต้อง (จากประโยคของนักเรียน)<div class="sent">${esc(r.corrected)}</div></div>`
      : `<div class="model">✅ ตัวอย่างโครงสร้าง<div class="sent">${r.type === 2 ? "If I were an ocean diver, I would take out the trash from the sea." : "If we plant trees, we will protect the soil."}</div></div>`;
    return `<div class="sent" style="margin:6px 0">${highlight(r)}</div><ul>${items}</ul>${model}`;
  }
  function typeLabel(r) { return r.type ? `Type ${r.type} · ${r.type === 1 ? "เรื่องจริง" : "เรื่องสมมติ"}` : ""; }

  function check() {
    const text = $("#sentence").value.trim();
    if (!text) { $("#sentence").focus(); return; }
    const t = $("#type").value; const r = C.analyze(text, { type: t === "auto" ? "auto" : +t });
    attempt++;
    moveTurtle(r.zone);
    const box = $("#result");
    if (r.zone === "SAFE") {
      const pts = attempt === 1 ? 3 : attempt === 2 ? 2 : 1;
      state.score += pts; state.passed += 1; saveState();
      addHistory(text, r.type, attempt, pts); rememberMine(text);
      box.innerHTML = `<div class="result SAFE"><h3>${ZONE_INFO.SAFE.title}</h3><div class="sent">${esc(r.original)}</div>
        <p style="margin:8px 0 0">${typeLabel(r)} · ส่งตรวจ ${attempt} ครั้ง · ได้ <b>+${pts}</b> คะแนน 🎉 เต่ากลับถึง SAFE ZONE แล้ว</p></div>`;
      attempt = 0;
    } else if (attempt === 1) {
      box.innerHTML = `<div class="result ${r.zone}"><span class="level">ระดับที่ 1 · วิเคราะห์ด้วยตนเอง</span><h3>${ZONE_INFO[r.zone].title}</h3>
        <p style="margin:0">${esc(ZONE_INFO[r.zone].tip)} ${typeLabel(r) ? "· ระบบอ่านว่าเป็น " + typeLabel(r) : ""}</p>${hintsHTML(r)}
        <p class="hint-line" style="margin:6px 0 0">แก้ประโยคในช่องด้านบน แล้วกดส่งตรวจอีกครั้ง</p></div>`;
    } else {
      box.innerHTML = `<div class="result ${r.zone}"><span class="level">ระดับที่ ${attempt === 2 ? 2 : 3} · ห้องผ่าตัดประโยค</span><h3>${ZONE_INFO[r.zone].title}</h3>
        ${typeLabel(r) ? `<p style="margin:0">${typeLabel(r)}</p>` : ""}${detailHTML(r)}
        <p class="hint-line" style="margin:8px 0 0">แก้ตามคำอธิบาย แล้วส่งตรวจซ้ำจนกว่าเต่าจะกลับถึง SAFE ZONE</p></div>`;
    }
    updateStats();
  }
  $("#checkBtn").onclick = check;
  $("#sentence").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); check(); } });
  $("#newBtn").onclick = () => { $("#sentence").value = ""; $("#result").innerHTML = ""; attempt = 0; moveTurtle("SAFE"); updateStats(); $("#sentence").focus(); };
  $("#speakThis").onclick = () => { const t = $("#sentence").value.trim(); if (!t) { $("#sentence").focus(); return; } rememberMine(t); showRoom("speak"); selectSet("mine"); selectTarget({ en: t, th: "ประโยคของฉัน" }); };

  // history
  function addHistory(sentence, type, att, pts) {
    const h = store.get("lifeline-history", []);
    h.unshift({ time: new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }), name: $("#name").value.trim() || "-", type: "Type " + type, sentence, attempts: att, points: pts });
    store.set("lifeline-history", h.slice(0, 300)); renderHistory();
  }
  function renderHistory() {
    const h = store.get("lifeline-history", []);
    $("#hist").innerHTML = h.map(x => `<tr><td>${esc(x.time)}</td><td>${esc(x.name)}</td><td>${esc(x.type)}</td><td style="font-family:var(--en);font-weight:700">${esc(x.sentence)}</td><td>${x.attempts}</td><td>+${x.points}</td></tr>`).join("");
    $("#histEmpty").classList.toggle("hidden", h.length > 0);
  }
  $("#csvBtn").onclick = () => {
    const h = store.get("lifeline-history", []);
    const rows = [["เวลา", "ชื่อ", "Type", "ประโยค", "จำนวนครั้ง", "คะแนน"]].concat(h.map(x => [x.time, x.name, x.type, x.sentence, x.attempts, x.points]));
    const csv = "﻿" + rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "lifeline-history.csv"; a.click();
  };
  let clearArmed = false;
  $("#clearBtn").onclick = () => {
    if (!clearArmed) { clearArmed = true; $("#clearBtn").textContent = "กดอีกครั้งเพื่อยืนยัน"; setTimeout(() => { clearArmed = false; $("#clearBtn").textContent = "ล้างประวัติ"; }, 3000); return; }
    store.set("lifeline-history", []); state = { score: 0, passed: 0 }; saveState(); updateStats(); renderHistory(); clearArmed = false; $("#clearBtn").textContent = "ล้างประวัติ";
  };

  // ---------------- SCANNER ----------------
  let worker = null;
  $("#scanOpen").onclick = () => { $("#scanCard").classList.remove("hidden"); $("#scanCard").scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("#camInput").onchange = e => e.target.files[0] && scanFile(e.target.files[0]);
  $("#fileInput").onchange = e => e.target.files[0] && scanFile(e.target.files[0]);
  function setProg(p, msg) {
    $("#ocrProg").classList.remove("hidden"); $("#ocrProg i").style.width = Math.round(p * 100) + "%";
    if (msg) $("#ocrStatus").textContent = msg;
  }
  async function getWorker() {
    if (worker) return worker;
    const base = new URL("vendor/tesseract/", location.href).href;
    worker = await Tesseract.createWorker("eng", 1, {
      workerPath: base + "worker.min.js", corePath: base + "core", langPath: base + "lang", gzip: true,
      logger: m => { if (m.status === "recognizing text") setProg(m.progress, "กำลังอ่านตัวอักษร… " + Math.round(m.progress * 100) + "%"); else if (m.status) setProg(m.progress || 0, "กำลังเตรียมระบบอ่าน… (ครั้งแรกอาจใช้เวลาสักครู่)"); }
    });
    return worker;
  }
  function loadImage(file) {
    return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = URL.createObjectURL(file); });
  }
  function prepare(img) {
    // grayscale + contrast stretch, long side 1600–2400 px
    const long = Math.max(img.naturalWidth, img.naturalHeight);
    const k = long > 2400 ? 2400 / long : long < 1600 ? 1600 / long : 1;
    const cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    const g = cv.getContext("2d"); g.drawImage(img, 0, 0, cv.width, cv.height);
    const d = g.getImageData(0, 0, cv.width, cv.height), p = d.data, hist = new Uint32Array(256);
    for (let i = 0; i < p.length; i += 4) { const y = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) | 0; p[i] = y; hist[y]++; }
    const n = p.length / 4; let acc = 0, lo = 0, hi = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.02) { hi = v; break; } }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < p.length; i += 4) { let y = (p[i] - lo) * 255 / span; y = y < 0 ? 0 : y > 255 ? 255 : y; p[i] = p[i + 1] = p[i + 2] = y; }
    g.putImageData(d, 0, 0); return cv;
  }
  async function scanFile(file) {
    $("#scanWrap").classList.add("hidden"); $("#ocrRaw").classList.add("hidden");
    try {
      const img = await loadImage(file);
      $("#preview").src = img.src; $("#preview").classList.remove("hidden");
      setProg(0, "กำลังเตรียมระบบอ่าน…");
      const w = await getWorker();
      const { data } = await w.recognize(prepare(img));
      setProg(1, `อ่านเสร็จแล้ว · ความมั่นใจเฉลี่ย ${Math.round(data.confidence || 0)}%`);
      const low = (data.words || []).filter(x => x.confidence < 60).map(x => x.text);
      let raw = esc(data.text || "");
      low.forEach(t => { if (t.trim().length > 1) raw = raw.replace(esc(t), `<span class="lowconf">${esc(t)}</span>`); });
      $("#ocrRaw").innerHTML = `<p class="hint-line" style="margin:12px 0 0">ข้อความที่อ่านได้ (สีส้ม = ระบบไม่แน่ใจ ควรตรวจคำนั้น)</p><div class="ocrtext">${raw || "(อ่านไม่ได้)"}</div>`;
      $("#ocrRaw").classList.remove("hidden");
      const sents = C.splitSentences(data.text || "");
      $("#scanList").innerHTML = ""; (sents.length ? sents : [""]).forEach(s => addScanRow(s));
      $("#scanWrap").classList.remove("hidden");
      if (!sents.length) $("#ocrStatus").textContent = "อ่านประโยคจากรูปไม่ได้ ลองถ่ายใหม่ให้ชัดขึ้น หรือพิมพ์ประโยคในช่องด้านล่าง";
    } catch (err) {
      $("#ocrStatus").textContent = "อ่านรูปไม่สำเร็จ: " + (err && err.message ? err.message : err) + " · ลองรูปใหม่ หรือรีเฟรชหน้า";
    }
  }
  function addScanRow(text) {
    const n = $("#scanList").children.length + 1;
    const row = document.createElement("div"); row.className = "scanrow";
    row.innerHTML = `<div class="n">${n}</div><textarea spellcheck="false" aria-label="ประโยคที่ ${n}">${esc(text)}</textarea><button class="btn small ghost" title="ลบประโยคนี้" aria-label="ลบประโยคนี้">✕</button><div class="scanres"></div>`;
    row.querySelector("button").onclick = () => { row.remove(); [...$("#scanList").children].forEach((r, i) => r.querySelector(".n").textContent = i + 1); };
    $("#scanList").appendChild(row);
  }
  $("#scanAdd").onclick = () => addScanRow("");
  $("#scanCheck").onclick = () => {
    const t = $("#type").value; const reveal = $("#scanReveal").checked;
    [...$("#scanList").children].forEach(row => {
      const text = row.querySelector("textarea").value.trim(); const out = row.querySelector(".scanres");
      if (!text) { out.innerHTML = ""; return; }
      const r = C.analyze(text, { type: t === "auto" ? "auto" : +t });
      if (r.zone === "SAFE") rememberMine(text);
      const zoneName = { SAFE: "🛡️ SAFE", WARNING: "⚠️ WARNING", CRITICAL: "🚨 CRITICAL", CRISIS: "☠️ CRISIS" }[r.zone];
      out.innerHTML = `<div class="result ${r.zone}" style="margin-top:4px"><span class="badge b-${r.zone}">${zoneName}</span> ${typeLabel(r) ? `<span class="hint-line">${typeLabel(r)}</span>` : ""}
        ${r.zone === "SAFE" ? "" : (reveal ? detailHTML(r) : hintsHTML(r) + `<button class="btn small ghost more">ดูคำอธิบายและตัวอย่าง</button><div class="det hidden">${detailHTML(r)}</div>`)}
        <div class="row" style="margin-top:6px"><button class="btn small ghost say">🔊 ฝึกพูดประโยคนี้</button></div></div>`;
      const more = out.querySelector(".more"); if (more) more.onclick = () => { out.querySelector(".det").classList.remove("hidden"); more.remove(); };
      out.querySelector(".say").onclick = () => { const s = r.zone === "SAFE" ? text : (r.corrected || text); rememberMine(s); showRoom("speak"); selectSet("mine"); selectTarget({ en: s, th: "ประโยคจากงานเขียน" }); };
    });
  };

  // ---------------- SPEAK ROOM ----------------
  const VERBS = [["protect","protected","ปกป้อง"],["save","saved","ประหยัด / ช่วยชีวิต"],["reduce","reduced","ลด"],["recycle","recycled","รีไซเคิล"],["reuse","reused","ใช้ซ้ำ"],["keep","kept","รักษาไว้"],["prevent","prevented","ป้องกัน"],["preserve","preserved","อนุรักษ์"],["clean","cleaned","ทำความสะอาด"],["plant","planted","ปลูก"],["use","used","ใช้"],["help","helped","ช่วย"],["stop","stopped","หยุด"],["turn off","turned off","ปิด (ไฟ)"],["pick up","picked up","เก็บ"],["grow","grew","ปลูก / เติบโต"],["build","built","สร้าง"],["buy","bought","ซื้อ"],["take out","took out","นำออก"],["be","were","เป็น / อยู่"],["collect","collected","เก็บรวบรวม"],["throw away","threw away","ทิ้ง"],["waste","wasted","ใช้อย่างสิ้นเปลือง"],["bring","brought","นำมา"]];
  const NOUNS = [["trees","ต้นไม้"],["the forest","ป่า"],["the soil","ดิน"],["the air","อากาศ"],["sea turtles","เต่าทะเล"],["coral reefs","แนวปะการัง"],["the beach","ชายหาด"],["marine life","สิ่งมีชีวิตในทะเล"],["plastic waste","ขยะพลาสติก"],["the river","แม่น้ำ"],["fresh water","น้ำจืด"],["rainwater","น้ำฝน"],["the polar habitat","ถิ่นที่อยู่ขั้วโลก"],["endangered animals","สัตว์ใกล้สูญพันธุ์"],["wildlife","สัตว์ป่า"],["natural resources","ทรัพยากรธรรมชาติ"],["the environment","สิ่งแวดล้อม"],["energy","พลังงาน"],["solar energy","พลังงานแสงอาทิตย์"],["food waste","ขยะอาหาร"],["carbon emissions","การปล่อยคาร์บอน"],["our planet","โลกของเรา"],["pollution","มลพิษ"],["climate change","การเปลี่ยนแปลงสภาพภูมิอากาศ"]];
  const T1 = [["If we plant trees, we will protect the soil.","ถ้าเราปลูกต้นไม้ เราจะปกป้องดิน"],["If she recycles paper, we will reduce food waste.","ถ้าเธอรีไซเคิลกระดาษ เราจะลดขยะอาหาร"],["If my school cleans the river, people will use fresh water.","ถ้าโรงเรียนของฉันทำความสะอาดแม่น้ำ ผู้คนจะได้ใช้น้ำจืด"],["If farmers protect the soil, people will save rainwater.","ถ้าเกษตรกรปกป้องดิน ผู้คนจะประหยัดน้ำฝน"],["If people turn off the lights, they will save energy.","ถ้าผู้คนปิดไฟ พวกเขาจะประหยัดพลังงาน"],["If we reduce plastic bags, we will help our world.","ถ้าเราลดถุงพลาสติก เราจะช่วยโลกของเรา"]];
  const T2 = [["If I were an ocean diver, I would take out the trash from the sea.","ถ้าฉันเป็นนักดำน้ำ ฉันจะนำขยะออกจากทะเล"],["If I were a forest ranger, I would plant trees.","ถ้าฉันเป็นเจ้าหน้าที่ป่าไม้ ฉันจะปลูกต้นไม้"],["If students reduced pollution, the world would protect coral reefs.","ถ้านักเรียนลดมลพิษ โลกก็จะปกป้องแนวปะการังได้"],["If people used solar energy, we would save endangered animals.","ถ้าผู้คนใช้พลังงานแสงอาทิตย์ เราจะช่วยสัตว์ใกล้สูญพันธุ์ได้"],["If I were a green engineer, I would use solar energy.","ถ้าฉันเป็นวิศวกรสีเขียว ฉันจะใช้พลังงานแสงอาทิตย์"],["If we didn't use plastic bags, sea turtles would live longer.","ถ้าเราไม่ใช้ถุงพลาสติก เต่าทะเลจะมีชีวิตยืนยาวขึ้น"]];
  let curSet = "verbs", target = null;
  function rememberMine(s) { const m = store.get("lifeline-mine", []).filter(x => x !== s); m.unshift(s); store.set("lifeline-mine", m.slice(0, 20)); }
  function setItems(set) {
    if (set === "verbs") return VERBS.map(v => ({ en: v[0] + " — " + v[1], th: v[2] + " · V.1 → V.2", say: v[0] + ", " + v[1] }));
    if (set === "nouns") return NOUNS.map(v => ({ en: v[0], th: v[1] }));
    if (set === "t1") return T1.map(v => ({ en: v[0], th: v[1] }));
    if (set === "t2") return T2.map(v => ({ en: v[0], th: v[1] }));
    return store.get("lifeline-mine", []).map(s => ({ en: s, th: "ประโยคของฉัน" }));
  }
  function selectSet(set) {
    curSet = set; document.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.set === set))); renderItems();
  }
  document.querySelectorAll(".seg button").forEach(b => b.onclick = () => selectSet(b.dataset.set));
  function renderItems() {
    const list = setItems(curSet), box = $("#items");
    box.className = "items" + (curSet === "verbs" || curSet === "nouns" ? "" : " sents");
    if (!list.length) { box.innerHTML = `<p class="hint-line">ยังไม่มีประโยคของฉัน ไปที่ห้องตรวจประโยค ตรวจประโยคจนผ่าน SAFE หรือกด "ฝึกพูดประโยคนี้"</p>`; return; }
    box.innerHTML = list.map((it, i) => `<button class="item" data-i="${i}" ${target && target.en === it.en ? 'aria-current="true"' : ""}>${esc(it.en)}<small>${esc(it.th)}</small></button>`).join("");
    box.querySelectorAll(".item").forEach(b => b.onclick = () => { selectTarget(list[+b.dataset.i]); window.scrollTo({ top: 0, behavior: "smooth" }); });
  }
  function tokens(s) { return s.replace(/—/g, " ").split(/\s+/).filter(w => /[A-Za-z]/.test(w)); }
  function selectTarget(it) {
    target = it; stopSpeak();
    $("#target").innerHTML = tokens(it.say || it.en).map((w, i) => `<span class="w" data-i="${i}">${esc(w)}</span>`).join(" ");
    $("#stageTh").textContent = it.th || ""; $("#stageMeta").textContent = "แตะคำเพื่อฟังทีละคำ · กด 🎙️ แล้วพูดตาม";
    $("#heard").classList.add("hidden");
    document.querySelectorAll("#target .w").forEach(sp => sp.onclick = () => speak(sp.textContent.replace(/[^A-Za-z'-]/g, ""), { rate: rate() * 0.85 }));
    renderItems();
  }

  // voices: American English only
  let voices = [];
  const PREF = ["Samantha", "Google US English", "Microsoft Aria", "Microsoft Jenny", "Microsoft Guy", "Ava", "Allison", "Alex", "Nicky", "Aaron", "Zoe"];
  function loadVoices() {
    const all = speechSynthesis.getVoices();
    let us = all.filter(v => /en[-_]US/i.test(v.lang));
    $("#voiceNote").classList.toggle("hidden", us.length > 0);
    if (!us.length) { us = all.filter(v => /^en/i.test(v.lang)); $("#voiceNote").textContent = "เครื่องนี้ไม่มีเสียงสำเนียงอเมริกัน ระบบใช้เสียงภาษาอังกฤษอื่นแทน (ลองเปิดด้วย Chrome หรือ Safari)"; }
    us.sort((a, b) => rank(a) - rank(b));
    voices = us;
    const saved = store.get("lifeline-voice", "");
    $("#voice").innerHTML = us.map((v, i) => `<option value="${i}" ${v.name === saved ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("") || "<option>ไม่พบเสียงภาษาอังกฤษ</option>";
  }
  function rank(v) { const i = PREF.findIndex(p => v.name.includes(p)); return (i < 0 ? 50 : i) + (v.localService ? 0 : 0.5); }
  if ("speechSynthesis" in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  $("#voice").onchange = () => { const v = voices[+$("#voice").value]; if (v) store.set("lifeline-voice", v.name); };
  const rate = () => +$("#rate").value;
  $("#rate").oninput = () => { $("#rateVal").textContent = rate().toFixed(2).replace(/0$/, "") + "x"; };
  function speak(text, o) {
    if (!("speechSynthesis" in window)) return Promise.resolve();
    return new Promise(res => {
      const u = new SpeechSynthesisUtterance(text);
      const v = voices[+$("#voice").value]; if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
      u.rate = (o && o.rate) || rate(); u.pitch = 1;
      if (o && o.onboundary) u.onboundary = o.onboundary;
      u.onend = u.onerror = () => res();
      speechSynthesis.speak(u);
    });
  }
  let slowRun = 0;
  function stopSpeak() { slowRun++; if ("speechSynthesis" in window) speechSynthesis.cancel(); document.querySelectorAll("#target .w").forEach(w => w.classList.remove("now")); }
  $("#play").onclick = async () => {
    if (!target) return; stopSpeak();
    const spans = [...document.querySelectorAll("#target .w")]; const text = spans.map(s => s.textContent).join(" ");
    const starts = []; let pos = 0; spans.forEach(s => { starts.push(pos); pos += s.textContent.length + 1; });
    await speak(text, { onboundary: e => { if (e.name && e.name !== "word") return; let k = 0; starts.forEach((p, i) => { if (e.charIndex >= p) k = i; }); spans.forEach((s, i) => s.classList.toggle("now", i === k)); } });
    spans.forEach(s => s.classList.remove("now"));
  };
  $("#slow").onclick = async () => {
    if (!target) return; stopSpeak(); const run = slowRun;
    const spans = [...document.querySelectorAll("#target .w")];
    for (const s of spans) {
      if (run !== slowRun) return;
      spans.forEach(x => x.classList.remove("now")); s.classList.add("now");
      await speak(s.textContent.replace(/[^A-Za-z'-]/g, ""), { rate: Math.max(0.5, rate() * 0.75) });
      await new Promise(r => setTimeout(r, 180));
    }
    spans.forEach(x => x.classList.remove("now"));
  };

  // speech recognition (en-US)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false;
  const CONTR = { "we'll": "we will", "i'll": "i will", "you'll": "you will", "they'll": "they will", "he'll": "he will", "she'll": "she will", "it'll": "it will",
    "i'd": "i would", "we'd": "we would", "you'd": "you would", "they'd": "they would", "he'd": "he would", "she'd": "she would",
    "don't": "do not", "doesn't": "does not", "didn't": "did not", "won't": "will not", "wouldn't": "would not", "can't": "can not", "cannot": "can not", "it's": "it is", "i'm": "i am" };
  function norm(s) { return s.toLowerCase().replace(/[’`]/g, "'").replace(/—/g, " ").split(/\s+/).map(w => w.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "")).filter(Boolean).flatMap(w => (CONTR[w] || w).split(" ")); }
  function align(targetWords, heard) {
    // LCS over normalised words; returns set of matched target indices (by expanded index)
    const a = targetWords, b = heard, m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const hit = new Set(); let i = 0, j = 0;
    while (i < m && j < n) { if (a[i] === b[j]) { hit.add(i); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
    return hit;
  }
  function grade(alts) {
    const spans = [...document.querySelectorAll("#target .w")];
    // expanded target words with a pointer back to the visible span
    const tw = [], owner = [];
    spans.forEach((s, k) => norm(s.textContent).forEach(w => { tw.push(w); owner.push(k); }));
    let best = null;
    alts.forEach(t => { const hit = align(tw, norm(t)); if (!best || hit.size > best.hit.size) best = { t, hit }; });
    const okSpan = spans.map((_, k) => { const idx = owner.map((o, i) => o === k ? i : -1).filter(i => i >= 0); return idx.length > 0 && idx.every(i => best.hit.has(i)); });
    spans.forEach((s, k) => { s.classList.remove("now"); s.classList.toggle("ok", okSpan[k]); s.classList.toggle("miss", !okSpan[k]); });
    const pct = Math.round(100 * okSpan.filter(Boolean).length / spans.length);
    const msg = pct >= 90 ? "Excellent! ออกเสียงชัดมาก" : pct >= 70 ? "Good job! ฝึกคำสีแดงอีกครั้ง แตะคำนั้นเพื่อฟัง" : "ลองกด 🐢 ฟังช้าทีละคำ แล้วพูดตามใหม่";
    $("#heard").innerHTML = `<div class="score">${pct}%</div><div>${msg}</div><div style="margin-top:4px">ระบบได้ยินว่า: <b>${esc(best.t)}</b></div>`;
    $("#heard").classList.remove("hidden");
  }
  $("#rec").onclick = () => {
    if (!target) return;
    if (!SR) { $("#heard").innerHTML = "เบราว์เซอร์นี้ยังฟังเสียงพูดไม่ได้ ลองเปิดด้วย Chrome หรือ Safari (ถ้าเปิดจาก LINE ให้กดเปิดในเบราว์เซอร์)"; $("#heard").classList.remove("hidden"); return; }
    if (listening && rec) { rec.stop(); return; }
    stopSpeak();
    rec = new SR(); rec.lang = "en-US"; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
    let finalAlts = null;
    rec.onstart = () => { listening = true; $("#rec").classList.add("on"); $("#rec").textContent = "⏹️ หยุดฟัง"; $("#heard").innerHTML = "กำลังฟัง… พูดได้เลย"; $("#heard").classList.remove("hidden"); };
    rec.onresult = e => {
      const r = e.results[e.results.length - 1];
      if (r.isFinal) { finalAlts = [...r].map(a => a.transcript); }
      else $("#heard").innerHTML = "กำลังฟัง… <b>" + esc(r[0].transcript) + "</b>";
    };
    rec.onerror = e => { $("#heard").innerHTML = e.error === "not-allowed" || e.error === "service-not-allowed" ? "ยังไม่ได้อนุญาตไมโครโฟน กดอนุญาตที่แถบที่อยู่ของเบราว์เซอร์ แล้วลองใหม่" : e.error === "no-speech" ? "ไม่ได้ยินเสียง ลองพูดดังขึ้นอีกนิด" : "ฟังเสียงไม่สำเร็จ (" + esc(e.error) + ") ลองใหม่อีกครั้ง"; };
    rec.onend = () => { listening = false; $("#rec").classList.remove("on"); $("#rec").textContent = "🎙️ พูดตาม"; if (finalAlts && finalAlts.length) grade(finalAlts); };
    try { rec.start(); } catch (e) { /* already started */ }
  };

  // init
  updateStats(); renderHistory(); renderItems();
  window.LifelineApp = { grade, selectTarget, selectSet, showRoom, scanFile };
})();
