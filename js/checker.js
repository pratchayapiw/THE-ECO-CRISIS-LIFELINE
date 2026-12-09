/* Eco-Crisis Lifeline — Conditional sentence checker (Type 1 / Type 2)
   Rule-based, runs fully in the browser. Exposes window.LifelineChecker (and module.exports for tests). */
(function (root) {
  "use strict";

  // ---------- verb lexicon ----------
  const IRREG = {
    go:"went", come:"came", take:"took", make:"made", keep:"kept", give:"gave", see:"saw", buy:"bought",
    bring:"brought", build:"built", choose:"chose", find:"found", get:"got", have:"had", leave:"left",
    teach:"taught", think:"thought", write:"wrote", eat:"ate", drink:"drank", grow:"grew", throw:"threw",
    do:"did", put:"put", cut:"cut", become:"became", sell:"sold", read:"read", swim:"swam", fly:"flew",
    drive:"drove", ride:"rode", pay:"paid", spend:"spent", tell:"told", say:"said", speak:"spoke",
    hear:"heard", feel:"felt", feed:"fed", catch:"caught", rise:"rose", fall:"fell", lose:"lost", win:"won",
    run:"ran", sleep:"slept", sit:"sat", stand:"stood", wear:"wore", send:"sent", meet:"met", know:"knew",
    understand:"understood", forget:"forgot", begin:"began", lend:"lent", hold:"held", shut:"shut", set:"set",
    let:"let", hit:"hit", hurt:"hurt", cost:"cost", sing:"sang", draw:"drew", break:"broke", wake:"woke",
    mean:"meant", light:"lit", dig:"dug", hide:"hid", shake:"shook", steal:"stole", bite:"bit", blow:"blew",
    freeze:"froze", spread:"spread", find_:"found"
  };
  const PP = { go:"gone", take:"taken", give:"given", see:"seen", eat:"eaten", drink:"drunk", grow:"grown",
    throw:"thrown", do:"done", write:"written", ride:"ridden", choose:"chosen", speak:"spoken", fly:"flown",
    drive:"driven", know:"known", forget:"forgotten", begin:"begun", break:"broken", wake:"woken",
    steal:"stolen", freeze:"frozen", blow:"blown", swim:"swum", sing:"sung", draw:"drawn", fall:"fallen",
    rise:"risen", bite:"bitten", hide:"hidden", shake:"shaken", become:"become", come:"come", run:"run" };
  const DOUBLE = new Set(["stop","plan","drop","ban","shop","chop","plug","unplug","rob","jog","grab","hug","beg","drag","ship","skip","slip","trap","wrap","stir","prefer","refer","admit","permit","commit","control","travel_"]);
  const REGULAR = `use reduce protect save plant recycle reuse clean help stop carry pollute destroy preserve conserve
    separate collect turn walk need create prevent avoid support produce waste damage harm pick cover live die
    learn study visit play work start finish open close change fix repair wash cook share join ask talk listen
    look watch want like love hate try plan care hunt kill fish burn melt heat cool warm rain flood dry recover
    survive disappear appear increase decrease stay move sort donate ban block switch unplug install commute
    compost refill borrow remember improve solve clean drop shop return order travel arrive explain protect
    respect follow allow enjoy pass push pull test check count jump climb cross dance laugh cry smile shout
    print paint pack pour fill boil bake mix touch kick miss rest rescue release replace reach end lead_
    adopt plant water feed_ guard patrol monitor measure report vote cycle bike drive_ walk_ bike_ tidy empty
    decide hope wish need_ believe agree prepare practice protect_ restore develop design invent discover
    explore encourage remind teach_ train inform warn promise offer receive deliver transport import export
    limit control limit_ ignore damage_ attack rescue_ save_ breathe smell taste`.trim().split(/\s+/)
    .filter(w => !w.endsWith("_"));

  const LEX = new Map(); // form -> {base, kind}
  function add(form, base, kind) { if (!LEX.has(form)) LEX.set(form, { base, kind }); }
  function s3(b) {
    if (b === "have") return "has"; if (b === "do") return "does"; if (b === "go") return "goes";
    if (/(s|sh|ch|x|z|o)$/.test(b)) return b + "es";
    if (/[^aeiou]y$/.test(b)) return b.slice(0, -1) + "ies";
    return b + "s";
  }
  function pastReg(b) {
    if (/e$/.test(b)) return b + "d";
    if (/[^aeiou]y$/.test(b)) return b.slice(0, -1) + "ied";
    if (DOUBLE.has(b)) return b + b.slice(-1) + "ed";
    return b + "ed";
  }
  function ing(b) {
    if (b === "be") return "being"; if (b === "die") return "dying"; if (b === "lie") return "lying";
    if (/[^e]e$/.test(b) && b !== "see") return b.slice(0, -1) + "ing";
    if (DOUBLE.has(b) || /^(run|swim|sit|cut|put|get|hit|let|set|win|begin|shut|dig)$/.test(b)) return b + b.slice(-1) + "ing";
    return b + "ing";
  }
  function past(b) { return b === "be" ? "were" : (IRREG[b] || pastReg(b)); }
  function addVerb(b) {
    add(b, b, "base"); add(s3(b), b, "3s"); add(past(b), b, "past"); add(ing(b), b, "ing");
    if (PP[b]) add(PP[b], b, "pp"); else add(past(b), b, "past");
  }
  Object.keys(IRREG).filter(b => !b.endsWith("_")).forEach(addVerb);
  REGULAR.forEach(addVerb);
  // be / auxiliaries
  [["am","be","be-pres"],["is","be","be-pres"],["are","be","be-pres"],["was","be","be-past"],["were","be","be-past"],["be","be","base"],["been","be","pp"],["being","be","ing"]]
    .forEach(([f, b, k]) => LEX.set(f, { base: b, kind: k }));
  const NEG_PRES = { "don't": "do", "doesn't": "does", "dont": "do", "doesnt": "does" };
  const NEG_PAST = { "didn't": "did", "didnt": "did" };
  const MODALS = { will: "will", "won't": "will", wont: "will", "'ll": "will", would: "would", "wouldn't": "would", "'d": "would",
    can: "can", could: "could", may: "may", might: "might", should: "should", must: "must", "can't": "can", "couldn't": "could" };

  // ---------- word classes ----------
  const DET = new Set("the a an my our your their his her its this that these those some many every each no more less much any all several few both plenty".split(" "));
  const SUBJ_PRON = { i: "I", you: "pl", we: "pl", they: "pl", he: "3s", she: "3s", it: "3s" };
  const SING_PRON = new Set("everyone everybody someone somebody nobody anyone anybody everything nothing something each".split(" "));
  const PLURAL_IRR = new Set("people children men women police mice feet teeth fish sheep".split(" "));
  const SINGULAR_S = new Set("news class glass grass bus gas this mathematics physics lens series species".split(" "));

  // ---------- spelling ----------
  let DICT = null; // Set of known words
  const LESSON_WORDS = `if will would won't wouldn't i'll we'll you'll they'll he'll she'll it'll i'd we'd you'd they'd he'd she'd
    don't doesn't didn't isn't aren't wasn't weren't can't couldn't
    eco hero heroes recycling recyclable reusable biodegradable eco-friendly co2 earth's planet's
    microplastics microplastic deforestation greenhouse wildlife ecosystems emissions renewable solar
    coral reefs reef turtles turtle polar habitat habitats rainwater sustainable sustainably
    farmers factories governments teachers students
    trees tree forest forests soil air sea ocean oceans river rivers beach water energy plastic bags bottles bottle trash
    waste paper pollution environment planet world animals wildlife endangered resources natural fresh clean cleaner
    lights light electricity bicycle bus school community people everyone friends family heroes ranger diver explorer
    engineer guardian vet species rubbish garbage climate temperature global warming carbon dioxide fuel`.split(/\s+/);
  function setDictionary(words) { DICT = new Set(words.map(w => w.toLowerCase())); LESSON_WORDS.forEach(w => DICT.add(w)); }
  function known(w) {
    if (!DICT) return true;
    const lw = w.toLowerCase();
    if (DICT.has(lw) || LEX.has(lw) || /^\d+$/.test(lw)) return true;
    const st = lw.replace(/'s$/, "");
    if (DICT.has(st)) return true;
    if (/s$/.test(lw) && DICT.has(lw.slice(0, -1))) return true;
    return false;
  }
  function lev(a, b) {
    const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  const PRIORITY = new Set([...LESSON_WORDS, ...LEX.keys()]);
  function suggest(w) {
    if (!DICT) return null;
    const lw = w.toLowerCase(); let best = null, bd = 3;
    const scan = (word) => {
      if (Math.abs(word.length - lw.length) > 2) return;
      const d = lev(lw, word);
      if (d < bd) { bd = d; best = word; }
    };
    PRIORITY.forEach(scan);
    if (bd > 1) DICT.forEach(scan);
    return bd <= 2 ? best : null;
  }

  // ---------- helpers ----------
  const clean = s => String(s || "").replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
  const strip = w => w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, "");
  function words(s) { return s.split(/\s+/).map(strip).filter(Boolean); }
  function expandContraction(tok) {
    // "we'll" -> ["we","'ll"]; "i'd" -> ["i","'d"]
    const m = tok.match(/^([a-z]+)('ll|'d)$/i);
    return m ? [m[1], m[2].toLowerCase()] : [tok];
  }
  function subjNumber(subj) {
    const t = subj.map(x => x.toLowerCase());
    if (!t.length) return null;
    if (t.length === 1) {
      const w = t[0];
      if (w in SUBJ_PRON) return SUBJ_PRON[w];
      if (SING_PRON.has(w)) return "3s";
      if (PLURAL_IRR.has(w)) return "pl";
      if (SINGULAR_S.has(w)) return "3s";
      if (/[^s]s$/.test(w)) return "pl";
      return "3s";
    }
    if (t.includes("and")) return "pl";
    if (t[0] === "every" || t[0] === "each") return "3s";
    const head = t[t.length - 1];
    if (PLURAL_IRR.has(head)) return "pl";
    if (SINGULAR_S.has(head)) return "3s";
    if (/[^su]s$/.test(head)) return "pl";
    return "3s";
  }
  function findVerb(tokens) {
    // tokens: clause tokens AFTER "If" (or the whole main clause). Returns index of the first verb-like token.
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i].toLowerCase();
      if (i === 0 && !(w in MODALS) ) continue; // subject must come first
      const isVerb = LEX.has(w) || w in MODALS || w in NEG_PRES || w in NEG_PAST || w === "'ll" || w === "'d";
      if (!isVerb) continue;
      const prev = tokens[i - 1] ? tokens[i - 1].toLowerCase() : "";
      if (DET.has(prev) && !(w in MODALS)) continue; // "the plants", "our waste" -> noun
      return i;
    }
    return -1;
  }
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------- main ----------
  const SEV = { SAFE: 0, WARNING: 2, CRITICAL: 3, CRISIS: 4 };
  const MSG = {
    S1: ["CRISIS", "if", "ประโยคต้องมี If-clause และประโยคผลลัพธ์ครบทั้งสองส่วน", "ตรวจว่าประโยคมีทั้งส่วน If และส่วนผลลัพธ์"],
    S2: ["CRISIS", "main", "ประโยคผลลัพธ์ต้องมีประธานก่อน will / would", "ตรวจประธานในประโยคผลลัพธ์"],
    S3: ["CRISIS", "if", "If-clause ต้องมีประธานและกริยา", "ตรวจประธานและกริยาใน If-clause"],
    C1: ["CRITICAL", "if", "ห้ามใช้ will / would ใน If-clause", "ตรวจกริยาใน If-clause"],
    C2: ["CRITICAL", "if", "Type 2 ใช้กริยาช่อง 2 (V.2) หรือ were ใน If-clause", "ตรวจกริยาใน If-clause"],
    T1: ["CRITICAL", "if", "Type 1 ใช้ Present Simple ใน If-clause (V.1 หรือ V.s/es) ไม่ใช้ V.2", "ตรวจกริยาใน If-clause"],
    C3: ["CRITICAL", "main", "Type 1 ใช้ will ส่วน Type 2 ใช้ would ในประโยคผลลัพธ์", "ตรวจ will / would ในประโยคผลลัพธ์"],
    M1: ["CRITICAL", "main", "ประโยคผลลัพธ์ต้องมี will (Type 1) หรือ would (Type 2)", "ตรวจ will / would ในประโยคผลลัพธ์"],
    W2: ["CRITICAL", "main", "หลัง will / would ต้องใช้กริยารูปพื้นฐาน V.1 ไม่เติม s, ed หรือ ing", "ตรวจกริยาหลัง will / would"],
    W1: ["WARNING", "if", "Type 1: ประธานเอกพจน์ (he, she, it, my school, everyone) กริยาต้องเติม s / es", "ตรวจกริยาใน If-clause ให้ตรงกับประธาน"],
    W1b: ["WARNING", "if", "Type 1: ประธานพหูพจน์ หรือ I / you / we / they ใช้กริยา V.1 ไม่เติม s", "ตรวจกริยาใน If-clause ให้ตรงกับประธาน"],
    BE1: ["WARNING", "if", "Verb to be ใน Type 1: I → am · he / she / it / เอกพจน์ → is · you / we / they / พหูพจน์ → are", "ตรวจ verb to be ใน If-clause"],
    W4: ["WARNING", "if", "Type 2 ใช้ were กับทุกประธาน เช่น If I were…", "ตรวจ verb to be ใน If-clause"],
    W5: ["WARNING", "main", "บทเรียนนี้ฝึก will (Type 1) และ would (Type 2) ลองเปลี่ยน modal ในประโยคผลลัพธ์", "ตรวจ will / would ในประโยคผลลัพธ์"],
    X1: ["WARNING", "punct", "If-clause ขึ้นต้นประโยค ต้องมี comma ( , ) คั่นก่อนประโยคผลลัพธ์", "ตรวจเครื่องหมายวรรคตอน"],
    X2: ["WARNING", "punct", "ประโยคผลลัพธ์ขึ้นก่อน ไม่ต้องใส่ comma หน้า if", "ตรวจเครื่องหมายวรรคตอน"],
    P1: ["WARNING", "punct", "ประโยคต้องจบด้วยจุด ( . )", "ตรวจเครื่องหมายวรรคตอน"],
    CAP1: ["WARNING", "punct", "ตัวอักษรแรกของประโยคต้องเป็นตัวพิมพ์ใหญ่", "ตรวจตัวพิมพ์ใหญ่"],
    CAP2: ["WARNING", "punct", "คำว่า I ต้องเป็นตัวพิมพ์ใหญ่เสมอ", "ตรวจตัวพิมพ์ใหญ่"],
    SP1: ["WARNING", "spell", "พบคำที่อาจสะกดผิด", "ตรวจการสะกดคำ"]
  };

  function analyze(input, opts) {
    opts = opts || {};
    const want = opts.type || "auto"; // "auto" | 1 | 2
    const original = clean(input);
    const errors = [];
    const err = (code, word, fix) => errors.push({ code, zone: MSG[code][0], part: MSG[code][1], message: MSG[code][2], hint: MSG[code][3], word: word || null, fix: fix || null });
    const out = { original, errors, type: null, zone: "SAFE", corrected: null };
    if (!original) { err("S1"); return finish(out); }

    // punctuation / capitals
    const firstL = original.match(/[A-Za-z]/);
    if (firstL && firstL[0] !== firstL[0].toUpperCase()) err("CAP1", firstL[0]);
    if (/(^|[\s,])i(?=[\s,'.!?]|$)/.test(original)) err("CAP2", "i", "I");
    if (!/[.!?]$/.test(original)) err("P1");

    // spelling
    const fixes = {};
    words(original).forEach(w => {
      if (/^[A-Z][a-z]+$/.test(w) && w !== original.split(" ")[0].replace(/[^A-Za-z]/g, "")) return; // names
      if (!known(w)) { const s = suggest(w); fixes[w.toLowerCase()] = s; err("SP1", w, s); }
    });

    // split clauses
    const body = original.replace(/[.!?]+$/, "");
    let ifPart = "", mainPart = "", ifFirst = false;
    const lower = body.toLowerCase();
    if (/^if\b/.test(lower)) {
      ifFirst = true;
      const ci = body.indexOf(",");
      if (ci > 0) { ifPart = body.slice(0, ci); mainPart = body.slice(ci + 1); }
      else {
        // no comma: split before the subject of the main clause = just before the modal's subject
        const t = body.split(" ");
        let k = -1;
        for (let i = 2; i < t.length; i++) { const w = strip(t[i]).toLowerCase(); if (w in MODALS || /'(ll|d)$/.test(w)) { k = /'(ll|d)$/.test(w) ? i : i - 1; break; } }
        if (k > 1) {
          // walk back over a determiner/noun subject (e.g. "the world would")
          let s = k;
          while (s - 1 > 1 && DET.has(strip(t[s - 1]).toLowerCase())) s--;
          ifPart = t.slice(0, s).join(" "); mainPart = t.slice(s).join(" ");
          err("X1");
        } else { ifPart = body; mainPart = ""; }
      }
    } else {
      const m = lower.match(/,?\s+if\s+/);
      if (!m) { err("S1"); return finish(out); }
      mainPart = body.slice(0, m.index); ifPart = body.slice(m.index).replace(/^,?\s+/, "");
      if (m[0].trim().startsWith(",")) err("X2");
    }
    out.ifFirst = ifFirst; out.ifClause = ifPart.trim(); out.mainClause = mainPart.trim();
    if (!mainPart.trim()) { err("S1"); return finish(out); }

    // ----- if-clause -----
    const ifT = words(ifPart).slice(1).flatMap(expandContraction); // drop "If"
    const vi = findVerb(ifT);
    if (vi < 1) { err("S3"); return finish(out); }
    const ifSubj = ifT.slice(0, vi), ifVerb = ifT[vi].toLowerCase();
    const num = subjNumber(ifSubj);
    // ----- main clause -----
    const mT = words(mainPart).flatMap(expandContraction);
    let mi = mT.findIndex((w, i) => i > 0 && w.toLowerCase() in MODALS);
    let modal = mi >= 0 ? MODALS[mT[mi].toLowerCase()] : null;

    // type
    let type = want === 1 || want === 2 ? want : null;
    if (!type) {
      if (modal === "will" || modal === "can" || modal === "may") type = 1;
      else if (modal === "would" || modal === "could" || modal === "might") type = 2;
      else { const lx = LEX.get(ifVerb); type = (lx && (lx.kind === "past" || lx.kind === "be-past")) || ifVerb in NEG_PAST ? 2 : 1; }
    }
    out.type = type;

    // if-clause verb rules
    let fixIfVerb = null, fixNext = null;
    let dropIdx = -1;
    if (ifVerb in MODALS) {
      const nx = (ifT[vi + 1] || "").toLowerCase(); const lx = LEX.get(nx);
      let need = null;
      if (lx) need = lx.base === "be" ? (type === 2 ? "were" : (num === "I" ? "am" : num === "3s" ? "is" : "are")) : (type === 2 ? past(lx.base) : (num === "3s" ? s3(lx.base) : lx.base));
      err("C1", ifT[vi], need ? "(ตัดออก) " + need : "(ตัดออก)");
      dropIdx = vi; if (need) { fixNext = need; }
    }
    else if (type === 1) {
      const lx = LEX.get(ifVerb);
      if (ifVerb in NEG_PAST) { err("T1", ifT[vi], num === "3s" ? "doesn't" : "don't"); fixIfVerb = num === "3s" ? "doesn't" : "don't"; }
      else if (ifVerb in NEG_PRES) {
        if (num === "3s" && NEG_PRES[ifVerb] === "do") { err("W1", ifT[vi], "doesn't"); fixIfVerb = "doesn't"; }
        if (num !== "3s" && NEG_PRES[ifVerb] === "does") { err("W1b", ifT[vi], "don't"); fixIfVerb = "don't"; }
      } else if (lx && lx.base === "be") {
        const need = num === "I" ? "am" : num === "3s" ? "is" : "are";
        if (lx.kind === "be-past") { err("T1", ifT[vi], need); fixIfVerb = need; }
        else if (ifVerb !== need) { err("BE1", ifT[vi], need); fixIfVerb = need; }
      } else if (lx) {
        const need = num === "3s" ? s3(lx.base) : lx.base;
        if ((lx.kind === "past" || lx.kind === "pp") && ifVerb !== need) { err("T1", ifT[vi], need); fixIfVerb = need; }
        else if (lx.kind === "ing") { err("T1", ifT[vi], need); fixIfVerb = need; }
        else if (ifVerb !== need) { err(num === "3s" ? "W1" : "W1b", ifT[vi], need); fixIfVerb = need; }
      }
    } else { // type 2
      const lx = LEX.get(ifVerb);
      if (ifVerb in NEG_PRES) { err("C2", ifT[vi], "didn't"); fixIfVerb = "didn't"; }
      else if (ifVerb in NEG_PAST) { /* ok */ }
      else if (lx && lx.base === "be") {
        if (lx.kind === "be-pres" || lx.kind === "base") { err("C2", ifT[vi], "were"); fixIfVerb = "were"; }
        else if (ifVerb === "was") { err("W4", "was", "were"); fixIfVerb = "were"; }
      } else if (lx) {
        const need = past(lx.base);
        if (lx.kind !== "past" && ifVerb !== need) { err("C2", ifT[vi], need); fixIfVerb = need; }
      }
    }

    // main clause rules
    if (mi < 0) {
      // maybe modal at index 0 => missing subject
      if (mT.length && mT[0].toLowerCase() in MODALS) { err("S2"); modal = MODALS[mT[0].toLowerCase()]; mi = 0; }
      else err("M1");
    }
    let fixModal = null, fixMainVerb = null, mvIdx = -1;
    if (mi >= 0) {
      const mw = mT[mi].toLowerCase();
      const neg = /n't$/.test(mw) || (mT[mi + 1] || "").toLowerCase() === "not";
      if (type === 1 && modal === "would") { err("C3", mT[mi], neg ? "won't" : "will"); fixModal = neg ? "won't" : "will"; }
      else if (type === 2 && modal === "will") { err("C3", mT[mi], neg ? "wouldn't" : "would"); fixModal = neg ? "wouldn't" : "would"; }
      else if (!["will", "would"].includes(modal)) { err("W5", mT[mi], type === 1 ? "will" : "would"); fixModal = type === 1 ? "will" : "would"; }
      mvIdx = mi + 1; if ((mT[mvIdx] || "").toLowerCase() === "not") mvIdx++;
      const v = (mT[mvIdx] || "").toLowerCase();
      const lx = LEX.get(v);
      if (lx && lx.kind !== "base") {
        const need = lx.base === "be" ? "be" : lx.base;
        err("W2", mT[mvIdx], need); fixMainVerb = need;
      }
    }
    out.ifSubject = ifSubj.join(" "); out.ifVerb = ifT[vi]; out.subjectNumber = num;
    out.modal = mi >= 0 ? mT[mi] : null; out.mainVerb = mvIdx >= 0 ? mT[mvIdx] || null : null;

    // ----- corrected sentence -----
    try {
      const fixWord = w => { const k = w.toLowerCase(); return fixes[k] ? fixes[k] : (k === "i" ? "I" : w); };
      const ifTok = ifT.map((w, i) => i === vi && fixIfVerb ? fixIfVerb : (dropIdx >= 0 && i === vi + 1 && fixNext ? fixNext : fixWord(w))).filter((w, i) => i !== dropIdx);
      const mTok = mT.map((w, i) => i === mi && fixModal ? fixModal : (i === mvIdx && fixMainVerb ? fixMainVerb : fixWord(w)));
      if (mi === 0 && errors.some(e => e.code === "S2")) mTok.unshift(ifSubj.map(fixWord).join(" ").toLowerCase() === "i" ? "I" : "we");
      let mainStr = mTok.join(" ").replace(/\s+'(ll|d)\b/g, "'$1");
      let ifStr = "if " + ifTok.join(" ").replace(/\s+'(ll|d)\b/g, "'$1");
      let sent = ifFirst ? cap1(ifStr) + ", " + mainStr : cap1(mainStr) + " " + ifStr;
      sent = sent.replace(/\bi\b/g, "I").replace(/\s+/g, " ").trim() + ".";
      out.corrected = errors.some(e => e.code === "M1") ? null : sent;
    } catch (e) { out.corrected = null; }
    return finish(out);
  }

  function finish(out) {
    let worst = 0;
    out.errors.forEach(e => { worst = Math.max(worst, SEV[e.zone]); });
    out.zone = worst >= 4 ? "CRISIS" : worst >= 3 ? "CRITICAL" : worst >= 2 ? "WARNING" : "SAFE";
    if (out.zone === "CRISIS") out.corrected = null;
    return out;
  }

  // split free text (e.g. from a scanned page) into sentences
  function splitSentences(text) {
    const t = clean(String(text || "").replace(/\r/g, "\n").replace(/[ \t]*\n[ \t]*/g, "\n"));
    const parts = [];
    String(text || "").replace(/\r/g, "").split(/\n{2,}/).forEach(block => {
      const b = clean(block.replace(/\n/g, " "));
      if (!b) return;
      // break after . ! ? and also before a capitalised "If" that starts a new sentence
      b.split(/(?<=[.!?])\s+|\s+(?=If\s)/).forEach(s => {
        const x = clean(s).replace(/^\d+[.)]\s*/, "").replace(/^[-•*]\s*/, "");
        if (x && /[a-z]/i.test(x) && x.split(" ").length >= 3) parts.push(x);
      });
    });
    return t ? parts : [];
  }

  const API = { analyze, splitSentences, setDictionary, suggest, s3, past, LEX, MSG };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.LifelineChecker = API;
})(typeof window !== "undefined" ? window : this);
