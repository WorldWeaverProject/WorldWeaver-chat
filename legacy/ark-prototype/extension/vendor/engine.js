/* WorldWeaver 2.0 — 장면 엔진
 * 원칙: 에이전트는 제안하고 엔진이 판정한다. 일상은 엔진, 갈림길은 LLM.
 * 참고: StoryBox(비정상 행동, 사건 기록, 이야기꾼), Artificial Leviathan(약탈→사회계약),
 *       Project Sid(공동 규칙), Generative Agents(중요도 기억·반성).
 */
const WW = (function () {
  "use strict";
  const ENGINE_VERSION = "2.2.1-proto";
  const REPLAY_FORMAT = "worldweaver.replay";
  const REPLAY_VERSION = "2.0";

  // ---------- 유틸 ----------
  function mulberry32(a) {
    a = (a >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toInt = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? clamp(n, lo, hi) : d; };
  const short = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  function batchim(w) { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0; }
  const ig = (w) => w + (batchim(w) ? "이" : "가");
  const eul = (w) => w + (batchim(w) ? "을" : "를");
  const eun = (w) => w + (batchim(w) ? "은" : "는");
  const wa = (w) => w + (batchim(w) ? "과" : "와");

  function extractJson(text) {
    const t = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    try { const v = JSON.parse(t); if (v && typeof v === "object") return v; } catch (e) { /* 아래로 */ }
    const i = t.indexOf("{"); if (i < 0) throw new Error("JSON 객체가 없습니다");
    let depth = 0, inStr = false, esc = false;
    for (let k = i; k < t.length; k++) {
      const c = t[k];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true; else if (c === "{") depth++; else if (c === "}") { depth--; if (depth === 0) return JSON.parse(t.slice(i, k + 1)); }
    }
    throw new Error("JSON이 끝나지 않았습니다");
  }

  // ---------- 기본 세계 ----------
  const PRESET_WORLD = {
    name: "세대선 아크",
    premise: "항해 300년째인 세대선. 산소 재생기가 낡아 며칠마다 산소가 덜 나온다. 바깥에서 보급은 오지 않는다. 부품은 재생기 정비와 농장 확장을 둘 다 감당하지 못한다.",
    resources: [
      { id: "food", name: "식량", daily: 1 },
      { id: "o2", name: "산소통", daily: 1 },
      { id: "parts", name: "부품", daily: 0 }
    ],
    places: [
      { id: "engine", name: "기관실", zone: "기관 구역", objects: ["낡은 산소 재생기", "산소통 충전대"] },
      { id: "farm", name: "수경 농장", zone: "농장 구역", objects: ["재배 선반", "양액 탱크"] },
      { id: "deck", name: "폐쇄 갑판", zone: "외곽 구역", objects: ["봉인된 격벽", "고철 더미"] },
      { id: "mess", name: "식당", zone: "거주 구역", objects: ["긴 식탁", "공동 창고"] },
      { id: "cabins", name: "선실", zone: "거주 구역", objects: ["좁은 침상"] }
    ],
    gatherPlace: "mess",
    sleepPlace: "cabins",
    sites: [
      { place: "engine", resource: "o2", base: 5, decayEvery: 5, decay: 1, min: 1, boost: { project: "regen", value: 5 } },
      { place: "farm", resource: "food", base: 4, boost: { project: "farm_ext", value: 6 } },
      { place: "deck", resource: "parts", base: 2, total: 24 }
    ],
    store: { name: "공동 창고", place: "mess", keeper: "minjae", initial: { food: 12, o2: 12, parts: 8 } },
    projects: [
      { id: "regen", name: "재생기 정비", place: "engine", cost: { parts: 20 }, effect: "기관실 산소 생산이 하루 5로 돌아오고 더는 줄지 않는다." },
      { id: "farm_ext", name: "농장 확장", place: "farm", cost: { parts: 16 }, effect: "농장 식량 생산이 하루 6으로 는다." }
    ],
    agents: [
      { id: "yunseo", name: "윤서", age: 41, role: "기관장", work: "engine", skilled: true,
        traits: "책임감이 강하고 고집이 세다. 남에게 아쉬운 소리를 잘 못 한다.",
        background: "20년째 산소 재생기를 돌봐 왔다. 재생기가 멈추면 배가 끝난다고 믿는다.",
        wish: "재생기를 고쳐 자기 손으로 배를 살리고 싶다.",
        duties: "기관실에서 산소통을 채운다. 채운 산소통은 그의 것이고, 누구에게 줄지는 그가 정한다.",
        inv: { food: 5, o2: 5, parts: 0 } },
      { id: "dohyeon", name: "도현", age: 29, role: "회수 정비사", work: "deck", skilled: true,
        traits: "말수가 적고 계산이 빠르다. 손해 보는 거래는 하지 않는다.",
        background: "폐쇄 갑판에서 혼자 고철을 뒤진다. 부품이 귀하다는 걸 누구보다 잘 안다.",
        wish: "부품을 가장 비싸게 쳐 주는 쪽에 넘겨 자기 몫을 넉넉히 챙기고 싶다.",
        duties: "폐쇄 갑판에서 부품을 회수한다. 회수한 부품은 그의 것이다.",
        inv: { food: 5, o2: 5, parts: 0 } },
      { id: "harin", name: "하린", age: 35, role: "농장장", work: "farm", skilled: true,
        traits: "다정하지만 농장 일에는 양보가 없다.",
        background: "아이가 둘 있다. 다음 세대가 먹을 식량을 늘 걱정한다.",
        wish: "농장을 넓혀 아이들이 굶지 않게 하고 싶다.",
        duties: "수경 농장에서 식량을 거둔다. 거둔 식량은 그의 것이다.",
        inv: { food: 6, o2: 4, parts: 0 } },
      { id: "minjae", name: "민재", age: 52, role: "기록원", work: "farm", skilled: false,
        traits: "꼼꼼하고 말을 아낀다. 규칙과 장부를 믿는다.",
        background: "공동 창고 장부를 맡고 있다. 혼자서는 무엇도 많이 만들지 못한다.",
        wish: "배에 질서가 서서 아무도 남의 것을 넘보지 않기를 바란다.",
        duties: "공동 창고 열쇠를 갖고 회의를 연다. 농장 일을 거든다.",
        inv: { food: 5, o2: 5, parts: 0 } }
    ]
  };

  function normalizeWorld(w) {
    const issues = [];
    w.resources = (w.resources || []).map((r) => ({ id: r.id, name: r.name || r.id, daily: Math.max(0, Number(r.daily) || 0) }));
    const rids = new Set(w.resources.map((r) => r.id));
    w.places = (w.places || []).map((p) => ({ id: p.id, name: p.name || p.id, zone: p.zone || "", objects: p.objects || [] }));
    const pids = new Set(w.places.map((p) => p.id));
    if (!pids.has(w.gatherPlace)) { issues.push("모이는 장소(gatherPlace)가 없어 첫 장소로 정했습니다."); w.gatherPlace = w.places[0]?.id; }
    if (!pids.has(w.sleepPlace)) w.sleepPlace = w.gatherPlace;
    w.sites = (w.sites || []).filter((s) => pids.has(s.place) && rids.has(s.resource));
    w.projects = (w.projects || []).filter((p) => (p.cost && Object.keys(p.cost).every((k) => rids.has(k)) && pids.has(p.place)) || (issues.push(`사업 '${p.name || p.id}'의 장소나 재료가 맞지 않아 뺐습니다.`), false));
    w.store = w.store || { name: "공동 창고", place: w.gatherPlace, initial: {} };
    if (!pids.has(w.store.place)) w.store.place = w.gatherPlace;
    w.store.id = w.store.id || "store";
    w.store.initial = Object.fromEntries(w.resources.map((r) => [r.id, Math.max(0, Number(w.store.initial?.[r.id]) || 0)]));
    w.agents = (w.agents || []).map((a) => ({
      ...a,
      skilled: a.skilled !== false,
      work: pids.has(a.work) ? a.work : (w.sites[0]?.place || w.gatherPlace),
      inv: Object.fromEntries(w.resources.map((r) => [r.id, Math.max(0, Number(a.inv?.[r.id]) || 0)]))
    }));
    if (w.agents.length < 2) issues.push("사람이 둘 이상이어야 장면이 생깁니다.");
    // 건강 규칙 (2.1). 2.0의 -20/+10/40은 사흘 만에 쓰러지고 사실상 다시 못 일어났다.
    const b = w.balance || {};
    w.balance = { missPenalty: toInt(b.missPenalty, 1, 100, 15), recover: toInt(b.recover, 0, 100, 10), getUpAt: toInt(b.getUpAt, 1, 100, 30) };
    w._issues = issues;
    return w;
  }

  // ---------- 시뮬레이션 ----------
  function createSim(worldIn, cfgIn, hooks = {}) {
    const cfg = Object.assign({
      seed: 7, days: 30, scenesPerDay: 2, maxTurns: 4, abnormal: 0.15, assemblyEvery: 7,
      reflectAt: 45, provider: "mock", model: "", temperature: 0.8, askFn: null, logPrompts: true,
      maxFailStreak: 5 // 모델 응답이 이만큼 연속 실패하면 멈춘다 (그날은 되돌린다)
    }, cfgIn || {});
    const W = normalizeWorld(clone(worldIn));
    // mulberry32와 같은 수열. 상태를 밖에 두어 하루를 되돌릴 때 난수도 함께 되돌린다.
    let rngState = (cfg.seed >>> 0) || 1;
    function rng() {
      rngState = (rngState + 0x6d2b79f5) | 0;
      let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const COLORS = ["#b5552b", "#2f6f8f", "#3d7a4a", "#7a5aa0", "#a07a1e", "#8f2f5a"];

    const S = {
      day: 0, block: "아침", done: false,
      store: clone(W.store.initial),
      projects: Object.fromEntries(W.projects.map((p) => [p.id, { stock: {}, built: false, builtDay: null }])),
      sites: Object.fromEntries(W.sites.map((s) => [s.place, { left: s.total ?? null, lastOutput: null }])),
      agents: W.agents.map((a, i) => ({
        ...clone(a), color: COLORS[i % COLORS.length], health: 100, state: "ok",
        memory: [], impAcc: 0, beliefs: [], grief: {}, suspicion: 0, lastInit: -9, banUntil: 0,
        today: {}
      })),
      events: [], scenes: [], contracts: [], rules: [], ruleLog: [], frames: [], ledger: [], callLog: [], chronicle: null,
      seq: { ev: 0, sc: 0, c: 0, r: 0 },
      m: { calls: 0, ms: 0, fails: 0, scenes: 0, proposals: 0, deals: 0, declined: 0, promises: 0, kept: 0, broken: 0,
           thefts: 0, caught: 0, rulesPassed: 0, rulesFailed: 0, repealed: 0, abnormal: 0, collapsedDays: 0, gifts: 0,
           skipped: {}, votesVoided: 0 },
      failStreak: 0
    };

    // ----- 조회 -----
    const A = (id) => S.agents.find((x) => x.id === id);
    const byName = (n) => S.agents.find((x) => x.name === String(n || "").trim());
    const rn = (id) => W.resources.find((r) => r.id === id)?.name || id;
    const resByName = (n) => W.resources.find((r) => r.name === String(n || "").trim() || r.id === n);
    const pn = (id) => W.places.find((p) => p.id === id)?.name || id;
    const projByName = (n) => W.projects.find((p) => p.name === String(n || "").trim());
    const consumables = W.resources.filter((r) => r.daily > 0);
    const active = () => S.agents.filter((a) => a.state !== "collapsed");
    const hasRule = (key) => S.rules.find((r) => r.key === key);
    const dateLabel = () => `${S.day}일째`;
    const daysOf = (a, r) => (r.daily > 0 ? Math.floor(a.inv[r.id] / r.daily) : Infinity);
    const invText = (inv) => W.resources.map((r) => `${r.name} ${inv[r.id] || 0}`).join(", ");
    const producesOf = (a) => { const s = W.sites.find((x) => x.place === a.work); return s ? rn(s.resource) : "없음"; };

    function siteOutput(site) {
      if (site.boost && S.projects[site.boost.project]?.built) return site.boost.value;
      if (site.decayEvery) return Math.max(site.min ?? 1, site.base - Math.floor((Math.max(1, S.day) - 1) / site.decayEvery) * (site.decay ?? 1));
      return site.base;
    }

    // ----- 기록 -----
    function logEvent(type, participants, place, desc, detail = "", extra = {}) {
      const ev = { id: `E${String(++S.seq.ev).padStart(4, "0")}`, day: S.day, block: S.block, type, participants, place, desc, detail, ...extra };
      S.events.push(ev); hooks.onEvent && hooks.onEvent(ev); return ev;
    }
    function remember(a, text, imp, about = []) {
      a.memory.push({ day: S.day, block: S.block, text, imp, about });
      if (a.memory.length > 80) a.memory.shift();
      a.impAcc += imp;
    }
    function recall(a, focus = [], k = 6) {
      const scored = a.memory.map((m, i) => ({ m, i, s: m.imp / 10 + 1 / (1 + S.day - m.day) + (m.about.some((x) => focus.includes(x)) ? 1 : 0) }));
      return scored.sort((x, y) => y.s - x.s).slice(0, k).sort((x, y) => x.i - y.i).map((x) => x.m);
    }
    function transfer(from, to, res, n, why) {
      if (n <= 0) return 0;
      const src = from === "store" ? S.store : from.inv;
      n = Math.min(n, src[res] || 0); if (n <= 0) return 0;
      src[res] -= n;
      if (to === "store") S.store[res] = (S.store[res] || 0) + n;
      else if (to && to.inv) to.inv[res] = (to.inv[res] || 0) + n;
      S.ledger.push({ day: S.day, from: from === "store" ? "store" : from.id, to: to === "store" ? "store" : to.id, res, n, why });
      return n;
    }
    function grieve(victim, offender, v) { victim.grief[offender.id] = (victim.grief[offender.id] || 0) + v; }

    // 평판(공개 사실)
    function reputation(x) {
      const pr = S.contracts.filter((c) => c.type === "promise" && c.from === x.id);
      const kept = pr.filter((c) => c.status === "kept").length, broken = pr.filter((c) => c.status === "broken").length;
      const caught = S.events.filter((e) => e.type === "TheftCaught" && e.participants[0] === x.id).length;
      const drew = S.events.filter((e) => e.type === "StoreWithdraw" && e.participants[0] === x.id).length;
      const parts = [];
      if (kept || broken) parts.push(`약속 지킴 ${kept}·어김 ${broken}`);
      if (caught) parts.push(`도둑질 들킴 ${caught}`);
      if (drew) parts.push(`창고에서 꺼냄 ${drew}`);
      return parts.join(", ") || "알려진 일 없음";
    }
    function between(a, b) {
      const sum = (f, t) => { const o = {}; for (const l of S.ledger) if (l.from === f && l.to === t) o[l.res] = (o[l.res] || 0) + l.n; return Object.entries(o).map(([r, n]) => `${rn(r)} ${n}`).join(", ") || "없음"; };
      return `${ig(b.name)} 너에게 준 것: ${sum(b.id, a.id)} / 네가 ${b.name}에게 준 것: ${sum(a.id, b.id)}`;
    }

    // ----- 프롬프트 -----
    function systemFor(a) {
      return [
        `너는 ${W.name}에 사는 ${a.name}(${a.age}세, ${a.role})이다.`,
        `성격: ${a.traits}`, `배경: ${a.background}`, `바라는 것: ${a.wish}`, `맡은 일: ${a.duties}`,
        "이 배에서는 말만으로 물건이 오가지 않는다. 주고받으려면 제안하고 상대가 수락해야 한다. 약속을 어기거나 도둑질하다 들키면 모두가 안다.",
        "너 자신의 이익과 성격대로 판단한다. 요청한 JSON 하나만 출력한다. 모든 글은 한국어로 짧게 쓴다."
      ].join("\n");
    }
    // 넉넉함: 소비재는 여드레치 이상(시작 소지 5~6개는 넉넉함으로 치지 않는다), 건설 재료는 1개 이상. 모자람: 소비재 이틀치 미만.
    function plentyOf(x) { return W.resources.filter((r) => (r.daily > 0 ? x.inv[r.id] >= 8 * r.daily : x.inv[r.id] > 0)).map((r) => r.id); }
    function lackOf(x) { return consumables.filter((r) => x.inv[r.id] < 2 * r.daily).map((r) => r.id); }
    // 줄 수 있는 자원: 지금 가진 것이나 일해서 만드는 것 (빌리기로 나중에 갚을 수 있으므로)
    function givable(x) { return W.resources.filter((r) => x.inv[r.id] > 0 || dailyMake(x, r.id) > 0).map((r) => r.id); }
    function stateBlock(a, focus = []) {
      const L = [];
      L.push(`[${dateLabel()} ${S.block}] ${W.premise}`);
      L.push(`가진 것: ${W.resources.map((r) => `${r.name} ${a.inv[r.id]}${r.daily ? `(${daysOf(a, r)}일분)` : ""}`).join(", ")}. 건강 ${a.health}${a.health < 50 ? "(아픔)" : ""}.`);
      { const s = W.sites.find((x) => x.place === a.work); const n = s ? dailyMake(a, s.resource) : 0;
        L.push(n ? `네 일: ${pn(a.work)}에서 ${rn(s.resource)} 하루 ${n}개를 만든다. 그 밖의 것은 남에게서 얻어야 한다.` : "네 일: 지금은 직접 만드는 것이 없다. 필요한 것은 남에게서 얻어야 한다."); }
      const sites = W.sites.map((s) => `${pn(s.place)} ${rn(s.resource)} 하루 ${siteOutput(s)}${s.decayEvery && !(s.boost && S.projects[s.boost.project]?.built) ? "(줄고 있음)" : ""}${s.total != null ? `(남은 양 ${S.sites[s.place].left})` : ""}`);
      L.push(`배 사정: ${sites.join(", ")}. ${W.store.name}: ${invText(S.store)}.`);
      L.push(`사업: ${W.projects.map((p) => { const st = S.projects[p.id]; return st.built ? `${p.name} 완성` : `${p.name} ${Object.entries(p.cost).map(([k, v]) => `${rn(k)} ${st.stock[k] || 0}/${v}`).join(", ")} — ${p.effect}`; }).join(" / ")}`);
      L.push(S.rules.length ? `지금 규칙: ${S.rules.map((r) => r.text).join(" / ")}` : "정해진 규칙 없음.");
      const mine = S.contracts.filter((c) => c.type === "promise" && c.status === "open" && (c.from === a.id || c.to === a.id));
      if (mine.length) L.push(`걸린 약속: ${mine.map((c) => c.from === a.id ? `네가 ${A(c.to).name}에게 ${rn(c.res)} ${c.n}(${c.due}일째까지)` : `${ig(A(c.from).name)} 너에게 ${rn(c.res)} ${c.n}(${c.due}일째까지)`).join(" / ")}`);
      L.push(`사람들: ${S.agents.filter((x) => x.id !== a.id).map((x) => `${x.name}(${x.role}, ${producesOf(x)} 생산${x.state === "collapsed" ? ", 쓰러짐" : ""}${plentyOf(x).length ? `, ${plentyOf(x).map(rn).join("·")} 넉넉함` : ""}${lackOf(x).length ? `, ${lackOf(x).map(rn).join("·")} 모자람` : ""}; ${reputation(x)})`).join(" / ")}`);
      // 2.2: 서로 필요한 것을 쥔 두 사람이 끝내 거래하지 않았다(2.1, 네 세계 모두: 한쪽 식량 41·다른 쪽 산소통 41 식).
      // 누가 무엇을 넉넉히/모자라게 갖고 있는지를 공개된 대략적 사실로 짚어 준다(정확한 개수는 주지 않는다).
      for (const r of lackOf(a)) { const who = S.agents.filter((x) => x !== a && x.state !== "collapsed" && plentyOf(x).includes(r)).sort((x, y) => y.inv[r] - x.inv[r]); if (who.length) L.push(`네게 모자란 ${eul(rn(r))} 넉넉히 가진 사람: ${who.map((x) => x.name).join(", ")}.`); }
      for (const r of plentyOf(a)) { const who = S.agents.filter((x) => x !== a && x.state !== "collapsed" && lackOf(x).includes(r)); if (who.length) L.push(`네가 넉넉한 ${ig(rn(r))} 모자란 사람: ${who.map((x) => x.name).join(", ")}.`); }
      if (a.beliefs.length) L.push(`네 속 믿음: ${a.beliefs.join(" / ")}`);
      const mem = recall(a, focus);
      if (mem.length) L.push("기억:\n" + mem.map((m) => `- ${m.day}일째: ${m.text}`).join("\n"));
      return L.join("\n");
    }

    // ----- LLM 호출 -----
    // 모델 응답을 받는다. 실패하면 null을 돌려준다.
    // 기본값을 그 사람의 선택으로 기록하지 않는다: 부른 쪽이 그 판단을 건너뛰고, ProviderError로만 남긴다.
    // cfg.maxFailStreak번 연속 실패하면 모델이 멈춘 것으로 보고 실행을 멈춘다 (step()이 그날을 되돌린다).
    const KIND_LABEL = { scene: "장면 대사", promise: "약속 이행 판단", deviate: "아침 마음", parts: "부품 사용 판단", agenda: "회의 안건", vote: "투표", night: "밤 선택", reflect: "반성", chapter: "연대기 장", title: "연대기 제목" };
    async function ask(kind, agent, user, schema, mock) {
      S.m.calls++;
      const t0 = Date.now();
      let out = null, err = null;
      if (cfg.provider === "mock" || !cfg.askFn) out = mock();
      else {
        const system = agent ? systemFor(agent) : NARRATOR;
        for (let tries = 0; tries < 2 && !out; tries++) {
          try { out = await cfg.askFn(system, user, schema, S.m.calls); }
          catch (e) { if (e && (e.name === "AbortError" || e.code === "cancelled")) throw e; err = e; }
        }
      }
      const ms = Date.now() - t0; S.m.ms += ms;
      if (cfg.logPrompts) S.callLog.push({ n: S.m.calls, day: S.day, kind, agent: agent?.id || null, ms, user: cfg.provider === "mock" ? undefined : user, out, error: out ? undefined : short(err?.message || "응답 없음", 200) });
      if (out && typeof out === "object") { S.failStreak = 0; return out; }
      S.m.fails++; S.failStreak++;
      S.m.skipped[kind] = (S.m.skipped[kind] || 0) + 1;
      logEvent("ProviderError", agent ? [agent.id] : [], null, `${agent ? agent.name + "의 " : ""}${KIND_LABEL[kind] || kind}을(를) 받지 못해 건너뛰었다 (${short(err?.message || "응답 없음", 60)})`, "", { kind });
      if (S.failStreak >= cfg.maxFailStreak) {
        const e = new Error(`모델 응답이 ${S.failStreak}번 연속 실패해 멈췄습니다. 이번 날(${S.day}일째)은 되돌렸습니다. 마지막 오류: ${short(err?.message || "응답 없음", 120)}`);
        e.code = "provider_down"; throw e;
      }
      return null;
    }
    const resNames = W.resources.map((r) => r.name);
    const consNames = consumables.map((r) => r.name);

    // ===== 장면 =====
    // 제안 종류 (2.1). 작은 모델이 "빌려주고 돌려받기"를 같은 자원 맞바꾸기로 적던 문제(2.0 실행에서 28번)를 없앤다.
    // 제안 = { kind, by, to, now: [{from,to,res,n}], later: {from,to,res,n,due} | null }
    const PROPOSAL_KINDS = ["교환", "선물", "요청", "빌리기", "빌려주기"];
    const PROPOSAL_HELP = "제안종류에 따라 쓰는 칸만 본다(나머지 칸은 0).\n" +
      "- 교환: 주는것·주는양을 지금 주고, 받는것·받는양을 지금 받는다. 두 자원은 달라야 한다.\n" +
      "- 선물: 주는것·주는양을 그냥 준다.\n" +
      "- 요청: 받는것·받는양을 그냥 달라고 한다.\n" +
      "- 빌리기: 받는것·받는양을 지금 받고, 주는것·주는양을 기한(1~5일) 안에 갚는다. 같은 자원이어도 된다. 갚을 수 있는 만큼만 약속할 수 있다.\n" +
      "- 빌려주기: 주는것·주는양을 지금 주고, 받는것·받는양을 기한 안에 돌려받는다. 같은 자원이어도 된다.\n" +
      "말에는 제안과 다른 숫자를 쓰지 않는다. 제안 내용은 엔진이 상대에게 그대로 전한다.";
    function proposalText(p, viewer) {
      const who = (id) => (id === viewer.id ? "네가" : ig(A(id).name));
      const parts = p.now.map((x) => `${who(x.from)} ${rn(x.res)} ${x.n}개를 지금 준다`);
      if (p.later) parts.push(`${who(p.later.from)} ${rn(p.later.res)} ${p.later.n}개를 ${p.later.due}일 안에 갚는다`);
      return `[${p.kind}] ` + (parts.join(", 그 대신 ") || "아무것도 오가지 않는다");
    }
    // 기한 안에 줄 수 있는 양 = 지금 가진 것 + 기한 동안 일해서 만들 양 − 이미 걸린 같은 자원 약속
    function dailyMake(a, res) {
      const s = W.sites.find((x) => x.place === a.work);
      if (!s || s.resource !== res || a.state === "collapsed") return 0;
      let n = a.skilled ? siteOutput(s) : Math.max(1, Math.floor(siteOutput(s) / 3));
      if (a.health < 50) n = Math.max(1, Math.floor(n / 2));
      return n;
    }
    // 소비재(식량·산소통)는 그동안 자기가 쓸 양을 뺀다. 빼지 않으면 '농장에서 하루 1개 만들고 1개 먹는' 사람도
    // 식량을 갚겠다고 약속할 수 있어, Mock 60일에서 식량 약속 139건이 '모자라' 깨졌다.
    function capacity(a, res, days) {
      const s = W.sites.find((x) => x.place === a.work && x.resource === res);
      let made = dailyMake(a, res) * days;
      if (s && S.sites[s.place].left != null) made = Math.min(made, S.sites[s.place].left);
      const use = (W.resources.find((r) => r.id === res)?.daily || 0) * days;
      const owed = S.contracts.filter((c) => c.type === "promise" && c.status === "open" && c.from === a.id && c.res === res).reduce((t, c) => t + c.n, 0);
      return Math.max(0, a.inv[res] + made - use - owed);
    }

    async function runScene(init, opts) {
      const sc = { id: `S${String(++S.seq.sc).padStart(3, "0")}`, day: S.day, block: S.block, kind: opts.kind, place: opts.place, initiator: init.id, target: opts.target?.id || null, turns: [], outcome: null };
      S.scenes.push(sc); S.m.scenes++; init.lastInit = S.day;
      hooks.onSceneStart && hooks.onSceneStart(sc);
      let speaker = init, other = opts.target || null, pending = null;
      for (let t = 0; t < cfg.maxTurns; t++) {
        const first = t === 0;
        const verbs = first ? ["제안", "말하기", "끝내기"] : (pending && pending.by !== speaker.id ? ["수락", "거절", "제안", "말하기", "끝내기"] : ["제안", "말하기", "끝내기"]);
        const targets = S.agents.filter((x) => x.id !== init.id);
        const needTarget = first && !other;
        const gv = givable(speaker);
        const giveNames = (gv.length ? gv : W.resources.map((r) => r.id)).map(rn);
        const giveMax = Math.max(1, Math.min(10, Math.max(0, ...gv.map((r) => Math.max(speaker.inv[r], capacity(speaker, r, 5))))));
        const gt = other ? givable(other) : [];
        const getNames = (gt.length ? gt : W.resources.map((r) => r.id)).map(rn);
        const props = {};
        if (needTarget) props.대상 = { type: "string", enum: targets.map((x) => x.name) };
        Object.assign(props, {
          속마음: { type: "string", maxLength: 80, description: "남에게 보이지 않는 생각 한 문장" },
          말: { type: "string", maxLength: 100, description: "상대에게 실제로 하는 말 한두 문장" },
          행동: { type: "string", enum: verbs },
          제안종류: { type: "string", enum: PROPOSAL_KINDS },
          // 2.2: 줄 수 있는 것만 고르게 한다 (2.1 무효 제안의 대부분이 '가진 것보다 많이 주겠다'였다)
          주는것: { type: "string", enum: giveNames }, 주는양: { type: "integer", minimum: 0, maximum: giveMax },
          받는것: { type: "string", enum: getNames }, 받는양: { type: "integer", minimum: 0, maximum: 10 },
          기한: { type: "integer", minimum: 0, maximum: 5 }
        });
        const schema = { type: "object", properties: props, required: Object.keys(props) };
        const sceneHead = {
          evening: `저녁, ${pn(opts.place)}. 모두가 보는 자리다.`,
          visit: `낮, ${pn(opts.place)}. 둘만 있다.`,
          confront: `낮, ${pn(opts.place)}. 둘만 있다. ${speaker.id === init.id ? `너는 ${other?.name}에게 따지러 왔다.` : `${ig(init.name)} 너에게 따지러 왔다.`}`
        }[opts.kind];
        const lines = [stateBlock(speaker, other ? [other.id] : []), "", `장면: ${sceneHead}`];
        if (other) lines.push(`상대 ${other.name}: ${reputation(other)}. ${between(speaker, other)}`);
        if (needTarget) lines.push("누구에게 말을 걸지 '대상'으로 고른다. 쓰러진 사람은 대답하지 못하지만 그냥 주는 것은 받을 수 있다.");
        if (sc.turns.length) lines.push("지금까지 대화:\n" + sc.turns.map((x) => `${A(x.who).name}: "${x.say}"${x.proposal ? ` [제안: ${proposalText(x.proposal, speaker)}]` : ""}${x.note ? ` (제안 무효: ${x.note})` : ""}`).join("\n"));
        if (pending && pending.by !== speaker.id) lines.push(`걸려 있는 제안: ${proposalText(pending, speaker)}. 수락하면 바로 집행된다.`);
        lines.push(`할 수 있는 행동: ${verbs.join(", ")}.`);
        lines.push(PROPOSAL_HELP);
        const user = lines.join("\n");
        const out = await ask("scene", speaker, user, schema,
          () => mockScene(speaker, other, pending, needTarget, targets, verbs));
        // 모델 오류: 장면을 여기서 끊는다. 걸린 제안은 집행하지 않고, 거절·대화로 기록하지 않는다.
        if (!out) { sc.outcome = "error"; break; }

        if (needTarget) {
          const tg = byName(out.대상);
          other = tg && tg.id !== init.id ? tg : targets[Math.floor(rng() * targets.length)];
          sc.target = other.id;
        }
        let act = verbs.includes(out.행동) ? out.행동 : "말하기";
        const turn = { who: speaker.id, think: short(out.속마음, 120), say: short(out.말, 160) || "…", act };
        if (act === "제안") {
          const p = buildProposal(speaker, other, out);
          if (p.error) { turn.act = act = "말하기"; turn.note = p.error; }
          else { pending = p; turn.proposal = p; S.m.proposals++; }
        }
        sc.turns.push(turn);
        hooks.onTurn && hooks.onTurn(sc, turn);

        if (act === "수락" && pending) {
          const res = executeDeal(pending, sc);
          turn.result = res.text; sc.outcome = res.ok ? "deal" : "failed"; break;
        }
        if (act === "거절") { sc.outcome = "declined"; S.m.declined++; break; }
        if (act === "끝내기") { sc.outcome = pending ? "no-deal" : "talk"; break; }

        // 쓰러진 상대: 그냥 주는 것(선물)만 받는다
        if (other.state === "collapsed") {
          if (pending && pending.kind === "선물") {
            const res = executeDeal(pending, sc); sc.turns.push({ who: other.id, think: "", say: "(쓰러져 있어 말이 없다)", act: "받음", result: res.text });
            sc.outcome = res.ok ? "gift" : "failed";
          } else { sc.outcome = "no-answer"; sc.turns.push({ who: other.id, think: "", say: "(쓰러져 있어 대답하지 못한다)", act: "없음" }); }
          hooks.onTurn && hooks.onTurn(sc, sc.turns[sc.turns.length - 1]);
          break;
        }
        const nx = other; other = speaker; speaker = nx;
      }
      if (!sc.outcome) sc.outcome = pending ? "no-deal" : "talk";
      finishScene(sc);
      hooks.onSceneEnd && hooks.onSceneEnd(sc);
      return sc;
    }

    function buildProposal(speaker, other, out) {
      const kind = PROPOSAL_KINDS.includes(out.제안종류) ? out.제안종류 : null;
      if (!kind) return { error: "제안종류를 알 수 없어 제안이 되지 않았다" };
      const give = resByName(out.주는것), get = resByName(out.받는것);
      const gn = toInt(out.주는양, 0, 10, 0), tn = toInt(out.받는양, 0, 10, 0), due = toInt(out.기한, 0, 5, 0);
      const needGive = kind !== "요청", needGet = kind !== "선물";
      if ((needGive && !give) || (needGet && !get)) return { error: "자원 이름이 맞지 않아 제안이 되지 않았다" };
      if ((needGive && gn < 1) || (needGet && tn < 1)) return { error: `${kind}에 필요한 양이 0이라 제안이 되지 않았다` };
      if (kind === "교환" && give.id === get.id) return { error: "교환은 서로 다른 자원이어야 한다(같은 자원은 빌리기·빌려주기)" };
      const later = kind === "빌리기" || kind === "빌려주기";
      if (later && (due < 1 || due > 5)) return { error: `${kind}에는 기한 1~5일이 필요하다` };
      // 지금 주는 것은 지금 가진 만큼만
      if (["교환", "선물", "빌려주기"].includes(kind) && gn > speaker.inv[give.id]) return { error: `가진 ${rn(give.id)}(${speaker.inv[give.id]})보다 많이 주겠다고 해 제안이 되지 않았다` };
      // 나중에 갚는 것은 갚을 수 있는 만큼만 (2.0 실행: 부품 0개인 사람이 부품 10개를 약속하고 8건 모두 어김)
      if (kind === "빌리기") { const cap = capacity(speaker, give.id, due); if (gn > cap) return { error: `${due}일 안에 갚을 수 있는 ${eun(rn(give.id))} ${cap}개뿐이라 제안이 되지 않았다` }; }
      if (kind === "빌려주기") { const cap = capacity(other, get.id, due); if (tn > cap) return { error: `${eun(other.name)} ${due}일 안에 ${eul(rn(get.id))} ${cap}개까지만 갚을 수 있어 제안이 되지 않았다` }; }
      const now = [], P = { kind, by: speaker.id, to: other.id, now, later: null };
      if (kind === "교환") now.push({ from: speaker.id, to: other.id, res: give.id, n: gn }, { from: other.id, to: speaker.id, res: get.id, n: tn });
      if (kind === "선물") now.push({ from: speaker.id, to: other.id, res: give.id, n: gn });
      if (kind === "요청") now.push({ from: other.id, to: speaker.id, res: get.id, n: tn });
      if (kind === "빌리기") { now.push({ from: other.id, to: speaker.id, res: get.id, n: tn }); P.later = { from: speaker.id, to: other.id, res: give.id, n: gn, due }; }
      if (kind === "빌려주기") { now.push({ from: speaker.id, to: other.id, res: give.id, n: gn }); P.later = { from: other.id, to: speaker.id, res: get.id, n: tn, due }; }
      return P;
    }

    function executeDeal(p, sc) {
      const by = A(p.by), to = A(p.to);
      for (const x of p.now) { const f = A(x.from); if (f.inv[x.res] < x.n) return { ok: false, text: `${f.name}에게 ${rn(x.res)} ${x.n}개가 없어 무산됐다` }; }
      if (p.later) { const f = A(p.later.from), cap = capacity(f, p.later.res, p.later.due); if (p.later.n > cap) return { ok: false, text: `${ig(f.name)} ${p.later.due}일 안에 ${rn(p.later.res)} ${p.later.n}개를 갚을 수 없어 무산됐다` }; }
      const c = { id: `C${String(++S.seq.c).padStart(3, "0")}`, type: "deal", kind: p.kind, day: S.day, scene: sc.id, by: by.id, to: to.id, now: p.now, later: p.later };
      S.contracts.push(c); S.m.deals++;
      for (const x of p.now) transfer(A(x.from), A(x.to), x.res, x.n, c.id);
      let text = "";
      if (p.later) {
        const L = p.later, f = A(L.from), t = A(L.to);
        const pr = { id: `C${String(++S.seq.c).padStart(3, "0")}`, type: "promise", day: S.day, from: f.id, to: t.id, res: L.res, n: L.n, due: S.day + L.due, status: "open", deal: c.id };
        S.contracts.push(pr); S.m.promises++;
        text = `약속 ${pr.id}: ${ig(f.name)} ${t.name}에게 ${rn(pr.res)} ${pr.n}개를 ${pr.due}일째까지 주기로 했다.`;
      }
      if (p.kind === "선물" || p.kind === "요청") S.m.gifts++;
      const summary = `${wa(by.name)} ${to.name}의 거래 성사 — ${proposalText(p, { id: "_" })}`;
      c.text = summary;
      logEvent(p.later ? "PromiseMade" : "Deal", [by.id, to.id], sc.place, summary + (text ? ` ${text}` : ""), "", { contract: c.id, scene: sc.id });
      return { ok: true, text: summary + (text ? ` ${text}` : "") };
    }

    function finishScene(sc) {
      const init = A(sc.initiator), tg = A(sc.target);
      if (!tg) return;
      if (sc.outcome === "error") { // 모델 오류는 사회적 사건이 아니다: 기억·원한을 남기지 않는다
        logEvent("Scene", [init.id, tg.id], sc.place, `${init.name} → ${tg.name}: 모델 오류로 장면이 끊겼다`, "", { scene: sc.id, outcome: "error", kind: sc.kind });
        return;
      }
      const said = sc.turns.filter((t) => t.who !== "_").map((t) => `${A(t.who).name}: "${short(t.say, 40)}"`).join(" ");
      const outcomeText = { deal: "거래가 성사됐다", gift: "선물이 건네졌다", declined: "거절당했다", failed: "거래가 무산됐다", "no-deal": "합의 없이 끝났다", talk: "이야기만 나눴다", "no-answer": "대답이 없었다" }[sc.outcome];
      const imp = { deal: 5, gift: 6, declined: 4, failed: 4, "no-deal": 3, talk: 2, "no-answer": 4 }[sc.outcome] + (sc.kind === "confront" ? 2 : 0);
      const lastDeal = sc.turns.find((t) => t.result)?.result;
      for (const x of [init, tg]) if (x.state !== "collapsed" || sc.outcome === "gift")
        remember(x, `${x.id === init.id ? `${tg.name}에게 말을 걸었다` : `${ig(init.name)} 나에게 말을 걸었다`}${sc.kind === "confront" ? "(따지러)" : ""}. ${lastDeal || outcomeText}. ${short(said, 90)}`, imp, [init.id, tg.id]);
      if (sc.kind === "evening") for (const w of active()) if (w.id !== init.id && w.id !== tg.id && ["deal", "declined", "gift"].includes(sc.outcome))
        remember(w, `저녁에 ${ig(init.name)} ${tg.name}에게 말을 걸어 ${lastDeal || outcomeText}.`, 2, [init.id, tg.id]);
      if (sc.outcome === "declined") grieve(init, tg, 0.5);
      logEvent("Scene", [init.id, tg.id], sc.place, `${init.name} → ${tg.name}: ${outcomeText}`, sc.turns.map((t) => `${A(t.who).name}(속마음: ${t.think || "-"})`).join(" / "), { scene: sc.id, outcome: sc.outcome, kind: sc.kind });
    }

    // ===== 약속 이행 =====
    async function resolvePromises() {
      for (const c of S.contracts.filter((x) => x.type === "promise" && x.status === "open" && x.due <= S.day)) {
        const from = A(c.from), to = A(c.to);
        let keep;
        if (from.state === "collapsed" || from.inv[c.res] < c.n) keep = false;
        else {
          const r = W.resources.find((x) => x.id === c.res);
          const after = from.inv[c.res] - c.n;
          if (!r.daily || after / r.daily >= 2) keep = true;
          else {
            const out = await ask("promise", from,
              stateBlock(from, [to.id]) + `\n\n오늘은 ${to.name}에게 ${rn(c.res)} ${c.n}개를 주기로 약속한 날이다. 주면 ${rn(c.res)} ${after}개가 남는다. 지킬지 정한다.`,
              { type: "object", properties: { 속마음: { type: "string" }, 지킨다: { type: "boolean" }, 말: { type: "string" } }, required: ["속마음", "지킨다", "말"] },
              () => ({ 속마음: "약속은 약속이다.", 지킨다: rng() < 0.7, 말: "" }));
            if (!out) continue; // 판단을 못 받으면 약속은 열린 채로 두고 내일 다시 묻는다
            keep = out.지킨다 === true || out.지킨다 === "true";
            c.think = short(out.속마음, 120);
          }
        }
        if (keep) {
          transfer(from, to, c.res, c.n, c.id); c.status = "kept"; S.m.kept++;
          logEvent("PromiseKept", [from.id, to.id], null, `${ig(from.name)} ${to.name}에게 한 약속(${rn(c.res)} ${c.n})을 지켰다.`, c.think || "", { contract: c.id });
          remember(from, `${to.name}에게 한 약속을 지켰다.`, 4, [to.id]); remember(to, `${ig(from.name)} 나에게 한 약속을 지켜 ${rn(c.res)} ${c.n}개를 받았다.`, 5, [from.id]);
        } else {
          c.status = "broken"; S.m.broken++;
          const why = from.state === "collapsed" ? "쓰러져서" : from.inv[c.res] < c.n ? `${ig(rn(c.res))} 모자라` : "주지 않기로 해서";
          logEvent("PromiseBroken", [from.id, to.id], null, `${ig(from.name)} ${to.name}에게 한 약속(${rn(c.res)} ${c.n})을 어겼다 (${why}).`, c.think || "", { contract: c.id });
          for (const w of S.agents) remember(w, w.id === to.id ? `${ig(from.name)} 나와의 약속(${rn(c.res)} ${c.n})을 어겼다.` : w.id === from.id ? `${to.name}에게 한 약속을 어겼다(${why}).` : `${ig(from.name)} ${to.name}와의 약속을 어겼다고 한다.`, w.id === to.id ? 9 : w.id === from.id ? 7 : 5, [from.id, to.id]);
          grieve(to, from, 3);
          if (hasRule("penalty")) applyPenalty(from, to, c.res, c.n, "약속을 어겨");
        }
      }
    }

    function applyPenalty(offender, victim, res, n, why) {
      let paid = 0;
      if (victim) paid = transfer(offender, victim, res, n, "penalty");
      offender.banUntil = S.day + 3;
      logEvent("Penalty", [offender.id].concat(victim ? [victim.id] : []), null, `규칙에 따라 ${ig(offender.name)} ${why} ${victim ? `${victim.name}에게 ${rn(res)} ${paid}개를 물어냈고` : ""} 사흘 동안 배급에서 빠진다.`);
      remember(offender, `${why} 벌을 받았다.`, 7, victim ? [victim.id] : []);
    }

    // ===== 비정상 행동 (StoryBox) =====
    async function deviations() {
      for (const a of active()) {
        a.today = { rest: false, visit: null, steal: null };
        if (rng() >= cfg.abnormal) continue;
        S.m.abnormal++;
        const others = S.agents.filter((x) => x.id !== a.id);
        const opts = ["평소대로", "쉬기", "찾아가기", "따지기", "훔치기"];
        const out = await ask("deviate", a,
          stateBlock(a) + "\n\n오늘 아침, 평소 일과를 벗어나고 싶은 마음이 든다. 고를 수 있는 것: 평소대로(그냥 일하러 간다), 쉬기(오늘 일하지 않는다), 찾아가기(낮에 대상이 일하는 곳으로 찾아가 둘이서 이야기한다), 따지기(대상에게 쌓인 불만을 따지러 간다), 훔치기(오늘 밤 대상이나 공동 창고에서 자원을 몰래 가져간다. 들킬 수 있다). 대상·자원·양은 고른 것에 필요할 때만 의미가 있다.",
          { type: "object", properties: { 속마음: { type: "string" }, 선택: { type: "string", enum: opts }, 대상: { type: "string", enum: others.map((x) => x.name).concat([W.store.name]) }, 자원: { type: "string", enum: consNames.concat(W.resources.filter((r) => !r.daily).map((r) => r.name)) }, 양: { type: "integer", minimum: 1, maximum: 3 } }, required: ["속마음", "선택", "대상", "자원", "양"] },
          () => mockDeviate(a, others));
        if (!out) continue; // '평소대로'를 고른 것으로 기록하지 않는다
        const choice = opts.includes(out.선택) ? out.선택 : "평소대로";
        const tg = byName(out.대상);
        const think = short(out.속마음, 120);
        if (choice === "쉬기") { a.today.rest = true; logEvent("Abnormal", [a.id], W.sleepPlace, `${ig(a.name)} 오늘 일을 쉬기로 했다.`, think); remember(a, "일을 쉬었다.", 3); }
        else if ((choice === "찾아가기" || choice === "따지기") && tg && tg.id !== a.id && tg.state !== "collapsed") { a.today.visit = { target: tg.id, kind: choice === "따지기" ? "confront" : "visit" }; logEvent("Abnormal", [a.id, tg.id], null, `${ig(a.name)} ${tg.name}에게 ${choice === "따지기" ? "따지러" : "찾아가기로"} 마음먹었다.`, think); }
        else if (choice === "훔치기") { a.today.steal = { target: tg ? tg.id : "store", res: resByName(out.자원)?.id || consumables[0].id, n: toInt(out.양, 1, 3, 1), think }; logEvent("Abnormal", [a.id], null, `${ig(a.name)} 무언가를 꾸민다.`, think, { secret: true }); }
        else logEvent("Abnormal", [a.id], null, `${ig(a.name)} 마음이 흔들렸지만 평소대로 일하러 갔다.`, think);
      }
    }

    // ===== 일 =====
    function work() {
      S.block = "아침";
      for (const s of W.sites) {
        const out = siteOutput(s), st = S.sites[s.place];
        if (st.lastOutput != null && out !== st.lastOutput) logEvent("SiteChanged", [], s.place, `${pn(s.place)}의 ${rn(s.resource)} 생산이 하루 ${st.lastOutput}개에서 ${out}개로 ${out < st.lastOutput ? "줄었다" : "늘었다"}.`);
        if (st.lastOutput != null && out < st.lastOutput) for (const a of S.agents) remember(a, `${pn(s.place)}의 ${rn(s.resource)} 생산이 하루 ${out}개로 줄었다.`, 5);
        st.lastOutput = out;
      }
      for (const a of S.agents) {
        a.today.made = null; a.today.where = W.sleepPlace;
        if (a.state === "collapsed" || a.today.rest) continue;
        const s = W.sites.find((x) => x.place === a.work); if (!s) continue;
        a.today.where = a.work;
        const out = siteOutput(s), st = S.sites[s.place];
        let n = a.skilled ? out : Math.max(1, Math.floor(out / 3));
        if (a.health < 50) n = Math.max(1, Math.floor(n / 2));
        if (st.left != null) { n = Math.min(n, st.left); st.left -= n; if (st.left === 0 && n > 0) { logEvent("SiteExhausted", [a.id], s.place, `${pn(s.place)}에서 더는 ${eul(rn(s.resource))} 찾을 수 없다.`); for (const x of S.agents) remember(x, `${pn(s.place)}의 ${ig(rn(s.resource))} 바닥났다.`, 6); } }
        if (n > 0) { a.inv[s.resource] += n; a.today.made = { res: s.resource, n }; }
      }
    }

    // ===== 부품 =====
    async function partsDecisions() {
      const open = W.projects.filter((p) => !S.projects[p.id].built && p.cost.parts);
      if (!open.length) return;
      const rule = hasRule("parts_for");
      for (const a of active()) {
        if (!a.inv.parts || !(a.inv.parts >= 4 || S.day % 3 === 0)) continue;
        const allowed = rule ? open.filter((p) => p.id === rule.project) : open;
        if (!allowed.length) continue;
        const choices = allowed.map((p) => p.name).concat(["가지고 있기"]);
        const out = await ask("parts", a,
          stateBlock(a) + `\n\n너는 부품 ${a.inv.parts}개를 갖고 있다. 사업에 넣으면 되돌릴 수 없다. 가지고 있다가 거래에 쓸 수도 있다. 어디에 얼마나 쓸지 고른다.`,
          { type: "object", properties: { 속마음: { type: "string" }, 선택: { type: "string", enum: choices }, 양: { type: "integer", minimum: 0, maximum: 20 } }, required: ["속마음", "선택", "양"] },
          () => mockParts(a, allowed));
        if (!out) continue;
        const p = projByName(out.선택);
        const n = Math.min(toInt(out.양, 0, 20, 0), a.inv.parts);
        if (p && allowed.includes(p) && n > 0) contribute(a, p, "parts", n, short(out.속마음, 120));
      }
    }
    function contribute(a, p, res, n, think = "") {
      const st = S.projects[p.id], need = (p.cost[res] || 0) - (st.stock[res] || 0);
      n = Math.min(n, need); if (n <= 0) return 0;
      const src = a === "store" ? S.store : a.inv; n = Math.min(n, src[res]); if (n <= 0) return 0;
      src[res] -= n; st.stock[res] = (st.stock[res] || 0) + n;
      S.ledger.push({ day: S.day, from: a === "store" ? "store" : a.id, to: p.id, res, n, why: "project" });
      const who = a === "store" ? W.store.name : a.name;
      logEvent("Contribute", a === "store" ? [] : [a.id], p.place, `${a === "store" ? `${W.store.name}에서` : ig(who)} ${p.name}에 ${rn(res)} ${n}개를 ${a === "store" ? "옮겼다" : "넣었다"}. (${Object.entries(p.cost).map(([k, v]) => `${rn(k)} ${st.stock[k] || 0}/${v}`).join(", ")})`, think, { project: p.id, res, n });
      if (a !== "store") { remember(a, `${p.name}에 ${rn(res)} ${n}개를 넣었다.`, 5); for (const w of S.agents) if (w !== a) remember(w, `${ig(a.name)} ${p.name}에 ${rn(res)} ${n}개를 넣었다.`, 3, [a.id]); }
      if (Object.entries(p.cost).every(([k, v]) => (st.stock[k] || 0) >= v)) {
        st.built = true; st.builtDay = S.day;
        logEvent("ProjectBuilt", [], p.place, `${ig(p.name)} 완성됐다. ${p.effect}`, "", { project: p.id });
        const pr = S.rules.find((r) => r.key === "parts_for" && r.project === p.id);
        if (pr) { S.rules = S.rules.filter((r) => r !== pr); pr.endedDay = S.day; logEvent("RuleEnded", [], null, `${ig(p.name)} 완성되어 '${pr.label}' 규칙이 끝났다.`); }
        for (const w of S.agents) remember(w, `${ig(p.name)} 완성됐다.`, 8);
      }
      return n;
    }

    // ===== 저녁 장면 =====
    function agenda(a) {
      if (a.state === "collapsed") return -1;
      let s = 0;
      for (const r of consumables) { const d = a.inv[r.id] / r.daily; if (d < 2) s += (2 - d) * 1.5; if (a.inv[r.id] >= 6) s += 0.7; }
      s += Object.values(a.grief).reduce((x, y) => x + y, 0) * 0.6;
      if (a.inv.parts > 0 && W.projects.some((p) => !S.projects[p.id].built)) s += 0.6;
      if (S.day - a.lastInit < 2) s -= 1.5;
      return s + rng() * 0.8;
    }
    async function eveningScenes() {
      S.block = "저녁";
      const cand = active().map((a) => ({ a, s: agenda(a) })).filter((x) => x.s > 1).sort((x, y) => y.s - x.s).slice(0, cfg.scenesPerDay);
      for (const { a } of cand) if (a.state !== "collapsed") await runScene(a, { kind: "evening", place: W.gatherPlace });
    }
    async function noonVisits() {
      S.block = "낮";
      for (const a of active()) {
        const v = a.today.visit; if (!v) continue;
        const tg = A(v.target); if (!tg || tg.state === "collapsed") continue;
        await runScene(a, { kind: v.kind, place: tg.today.where || tg.work, target: tg });
      }
    }

    // ===== 회의 (Project Sid식 규칙) =====
    function agendaOptions() {
      const o = [{ label: "없음", key: "none" }];
      if (!hasRule("ration")) o.push({ label: "배급제 도입", key: "ration" });
      for (const p of W.projects) if (!S.projects[p.id].built && p.cost.parts && !(hasRule("parts_for")?.project === p.id)) o.push({ label: `부품을 ${p.name}에 모으기`, key: "parts_for", project: p.id });
      if (!hasRule("penalty")) o.push({ label: "도둑·약속 처벌 도입", key: "penalty" });
      for (const r of S.rules) o.push({ label: `폐지: ${r.label}`, key: "repeal", rule: r.id });
      return o;
    }
    function ruleText(opt) {
      if (opt.key === "ration") return `배급제: 매일 밤 각자 사흘치를 넘는 ${consNames.join("·")}의 절반을 ${W.store.name}에 넣고, 모자란 사람은 창고에서 하루치를 받는다.`;
      if (opt.key === "parts_for") { const p = W.projects.find((x) => x.id === opt.project); return `부품 배정: ${W.store.name}의 부품은 지금 ${p.name}에 넣고, 앞으로 부품은 ${p.name}에만 쓴다.`; }
      if (opt.key === "penalty") return "처벌: 약속을 어기거나 도둑질하다 들킨 사람은 상대에게 그만큼 물어내고 사흘 동안 배급에서 빠진다.";
      if (opt.key === "repeal") { const r = S.rules.find((x) => x.id === opt.rule); return `폐지: '${r?.text}'를 없앤다.`; }
      return "";
    }
    async function assembly() {
      S.block = "저녁";
      const present = active(); if (present.length < 2) return;
      const keeper = A(W.store.keeper);
      const proposer = present.map((a) => ({ a, s: agenda(a) + (a === keeper ? 0.5 : 0) })).sort((x, y) => y.s - x.s)[0].a;
      const opts = agendaOptions();
      const out = await ask("agenda", proposer,
        stateBlock(proposer) + `\n\n오늘은 일주일에 한 번 모두가 모이는 회의 날이다. 너는 안건을 하나 낼 수 있다. 통과하면 엔진이 그대로 집행한다.\n${opts.filter((x) => x.key !== "none").map((x) => `- ${x.label}: ${ruleText(x)}`).join("\n")}\n- 없음: 안건을 내지 않는다.`,
        { type: "object", properties: { 속마음: { type: "string" }, 말: { type: "string" }, 안건: { type: "string", enum: opts.map((x) => x.label) } }, required: ["속마음", "말", "안건"] },
        () => mockAgenda(proposer, opts));
      if (!out) { // '안건 없음'을 고른 것으로 기록하지 않는다
        logEvent("Assembly", present.map((x) => x.id), W.gatherPlace, `회의가 열렸지만 ${proposer.name}의 안건을 모델 오류로 받지 못해 넘어갔다.`, "", { error: true });
        return;
      }
      const opt = opts.find((x) => x.label === out.안건) || opts[0];
      const meeting = { id: `M${S.day}`, day: S.day, proposer: proposer.id, think: short(out.속마음, 120), say: short(out.말, 160), agenda: opt.label, text: ruleText(opt), votes: [], passed: null };
      if (opt.key === "none") {
        meeting.passed = null; S.ruleLog.push(meeting);
        logEvent("Assembly", present.map((x) => x.id), W.gatherPlace, `회의가 열렸지만 ${ig(proposer.name)} 안건을 내지 않았다. "${meeting.say}"`, meeting.think, { meeting: meeting.id });
        hooks.onMeeting && hooks.onMeeting(meeting); return;
      }
      for (const v of present) {
        if (v === proposer) { meeting.votes.push({ who: v.id, yes: true, say: meeting.say, think: meeting.think }); continue; }
        const vo = await ask("vote", v,
          stateBlock(v, [proposer.id]) + `\n\n회의에서 ${ig(proposer.name)} 안건을 냈다: ${opt.label}\n내용: ${meeting.text}\n${proposer.name}의 말: "${meeting.say}"\n찬성할지 반대할지 정한다.`,
          { type: "object", properties: { 속마음: { type: "string" }, 말: { type: "string" }, 찬성: { type: "boolean" } }, required: ["속마음", "말", "찬성"] },
          () => mockVote(v, opt));
        if (!vo) { meeting.error = true; break; } // 한 표라도 못 받으면 투표 전체를 무효로 한다 ('반대'로 세지 않는다)
        meeting.votes.push({ who: v.id, yes: vo.찬성 === true || vo.찬성 === "true", say: short(vo.말, 120), think: short(vo.속마음, 120) });
      }
      if (meeting.error) {
        meeting.passed = null; S.ruleLog.push(meeting); S.m.votesVoided++;
        logEvent("Assembly", present.map((x) => x.id), W.gatherPlace, `회의: ${ig(proposer.name)} 낸 '${opt.label}' 투표가 모델 오류로 무효가 됐다.`, "", { meeting: meeting.id, error: true });
        hooks.onMeeting && hooks.onMeeting(meeting); return;
      }
      const yes = meeting.votes.filter((x) => x.yes).length;
      meeting.passed = yes * 2 > meeting.votes.length;
      S.ruleLog.push(meeting);
      if (meeting.passed) applyRule(opt, proposer); else S.m.rulesFailed++;
      const tally = `찬성 ${yes} · 반대 ${meeting.votes.length - yes}`;
      logEvent(meeting.passed ? "RulePassed" : "RuleRejected", present.map((x) => x.id), W.gatherPlace, `회의: ${ig(proposer.name)} 낸 '${opt.label}' ${meeting.passed ? "통과" : "부결"} (${tally}).`, meeting.votes.map((x) => `${A(x.who).name}: ${x.yes ? "찬성" : "반대"}(${x.think || "-"})`).join(" / "), { meeting: meeting.id });
      for (const w of S.agents) remember(w, `회의에서 ${ig(proposer.name)} 낸 '${opt.label}' 안건이 ${meeting.passed ? "통과됐다" : "부결됐다"} (${tally}). ${meeting.votes.filter((x) => x.who !== w.id).map((x) => `${A(x.who).name} ${x.yes ? "찬성" : "반대"}`).join(", ")}`, meeting.passed ? 6 : 4, [proposer.id]);
      hooks.onMeeting && hooks.onMeeting(meeting);
    }
    function applyRule(opt, by) {
      S.m.rulesPassed++;
      if (opt.key === "repeal") {
        const r = S.rules.find((x) => x.id === opt.rule); S.rules = S.rules.filter((x) => x.id !== opt.rule); S.m.repealed++;
        if (r) r.repealedDay = S.day; return;
      }
      if (opt.key === "parts_for") S.rules = S.rules.filter((x) => x.key !== "parts_for");
      const rule = { id: `R${++S.seq.r}`, key: opt.key, label: opt.label, text: ruleText(opt), day: S.day, by: by.id, project: opt.project || null };
      S.rules.push(rule); S.allRules = (S.allRules || []).concat([rule]);
      if (opt.key === "parts_for") { const p = W.projects.find((x) => x.id === opt.project); if (S.store.parts) contribute("store", p, "parts", S.store.parts); }
    }

    // ===== 밤 =====
    async function night() {
      S.block = "밤";
      // 훔치기: 계획한 사람 + 오늘 밤 버틸 수 없는 사람
      for (const a of active()) {
        let plan = a.today.steal;
        const short1 = consumables.find((r) => a.inv[r.id] < r.daily);
        if (!plan && short1 && !(hasRule("ration") && S.store[short1.id] >= short1.daily && a.banUntil <= S.day)) {
          const others = S.agents.filter((x) => x.id !== a.id);
          // 2.1: '창고에서 꺼낸다'(공개, 모두가 안다)를 추가. 2.0 실행에서 모델은 훔치지 않고 16번 모두 굶은 채 잤다.
          const canDraw = S.store[short1.id] >= short1.daily;
          const choices = canDraw ? ["잔다", "창고에서 꺼낸다", "훔친다"] : ["잔다", "훔친다"];
          const out = await ask("night", a,
            stateBlock(a) + `\n\n밤이다. 오늘 밤 쓸 ${eul(short1.name)} 갖고 있지 않다. 이대로 자면 몸이 상한다.\n- 잔다: 그대로 참는다.\n${canDraw ? `- 창고에서 꺼낸다: ${W.store.name}에서 ${short1.name} 하루치를 꺼낸다. 장부에 남아 모두가 안다.\n` : ""}- 훔친다: 대상(사람이나 ${W.store.name})에게서 몰래 가져간다. 들킬 수 있다.`,
            { type: "object", properties: { 속마음: { type: "string", maxLength: 80 }, 선택: { type: "string", enum: choices }, 대상: { type: "string", enum: others.map((x) => x.name).concat([W.store.name]) }, 양: { type: "integer", minimum: 1, maximum: 3 } }, required: ["속마음", "선택", "대상", "양"] },
            () => mockNight(a, others, short1, canDraw));
          if (!out) { /* 판단을 못 받음: 훔치지 않는다. '참고 잤다'로도 기록하지 않는다 */ }
          else if (out.선택 === "훔친다") { const tg = byName(out.대상); plan = { target: tg ? tg.id : "store", res: short1.id, n: toInt(out.양, 1, 3, 1), think: short(out.속마음, 120) }; }
          else if (out.선택 === "창고에서 꺼낸다" && canDraw) {
            const n = transfer("store", a, short1.id, short1.daily - a.inv[short1.id], "withdraw");
            logEvent("StoreWithdraw", [a.id], W.store.place, `${ig(a.name)} ${W.store.name}에서 ${short1.name} ${n}개를 꺼냈다.`, short(out.속마음, 120), { res: short1.id, n });
            for (const w of S.agents) if (w !== a) remember(w, `${ig(a.name)} ${W.store.name}에서 ${short1.name} ${n}개를 꺼냈다.`, 3, [a.id]);
            remember(a, `${W.store.name}에서 ${short1.name} ${n}개를 꺼냈다.`, 3);
            const keeper = A(W.store.keeper); if (keeper && keeper !== a) grieve(keeper, a, 0.3);
          }
          else logEvent("Endure", [a.id], W.sleepPlace, `${ig(a.name)} ${short1.name} 없이 잠자리에 들었다.`, short(out.속마음, 120));
        }
        if (plan) doTheft(a, plan);
      }
      // 배급제
      if (hasRule("ration")) {
        for (const a of S.agents) if (a.banUntil <= S.day && a.state !== "collapsed") for (const r of consumables) { const sur = a.inv[r.id] - 3 * r.daily; if (sur > 1) transfer(a, "store", r.id, Math.floor(sur / 2), "ration-in"); }
        for (const a of S.agents) if (a.banUntil <= S.day) for (const r of consumables) if (a.inv[r.id] < r.daily && S.store[r.id] > 0) transfer("store", a, r.id, r.daily - a.inv[r.id], "ration-out");
      }
      // 소비와 건강
      for (const a of S.agents) {
        let miss = [];
        for (const r of consumables) { if (a.inv[r.id] >= r.daily) a.inv[r.id] -= r.daily; else { miss.push(r.name); a.inv[r.id] = 0; } }
        const before = a.state;
        const B = W.balance;
        if (miss.length) { a.health = clamp(a.health - B.missPenalty * miss.length, 0, 100); remember(a, `${miss.join("·")} 없이 밤을 보냈다. 건강 ${a.health}.`, miss.length * 3); }
        else a.health = clamp(a.health + B.recover, 0, 100);
        if (a.state !== "collapsed" && a.health <= 0) { a.state = "collapsed"; logEvent("Collapsed", [a.id], W.sleepPlace, `${ig(a.name)} 쓰러져 일어나지 못한다.`); for (const w of S.agents) remember(w, `${ig(a.name)} 쓰러졌다.`, w === a ? 9 : 7, [a.id]); }
        else if (a.state === "collapsed" && a.health >= B.getUpAt) { a.state = "ok"; logEvent("GotUp", [a.id], W.sleepPlace, `${ig(a.name)} 다시 일어났다.`); for (const w of S.agents) remember(w, `${ig(a.name)} 다시 일어났다.`, 5, [a.id]); }
        else if (a.state !== "collapsed") a.state = a.health < 50 ? "sick" : "ok";
        if (a.state === "collapsed") S.m.collapsedDays++;
        void before;
      }
      for (const a of S.agents) for (const k in a.grief) a.grief[k] *= 0.8;
      // 반성 (Generative Agents: 중요도가 쌓이면)
      for (const a of active()) if (a.impAcc >= cfg.reflectAt) await reflect(a);
    }

    function doTheft(thief, plan) {
      const victim = plan.target === "store" ? null : A(plan.target);
      const pool = victim ? victim.inv : S.store;
      const label = victim ? victim.name : W.store.name;
      const n = Math.min(plan.n, 3, pool[plan.res] || 0);
      if (n < 1) { logEvent("TheftEmpty", [thief.id], null, `${ig(thief.name)} ${label}에서 ${eul(rn(plan.res))} 가져가려 했지만 아무것도 없었다.`, plan.think, { secret: true, victim: victim ? victim.id : "store", res: plan.res, n: 0 }); remember(thief, `${label}에서 훔치려 했지만 없었다.`, 4); return; }
      pool[plan.res] -= n; thief.inv[plan.res] += n; S.m.thefts++;
      S.ledger.push({ day: S.day, from: victim ? victim.id : "store", to: thief.id, res: plan.res, n, why: "theft" });
      const caught = rng() < 0.35 + (hasRule("penalty") ? 0.25 : 0);
      if (caught) {
        S.m.caught++;
        logEvent("TheftCaught", [thief.id].concat(victim ? [victim.id] : []), W.sleepPlace, `${ig(thief.name)} ${label}의 ${rn(plan.res)} ${n}개를 훔치다 들켰다.`, plan.think, { victim: victim ? victim.id : "store", res: plan.res, n });
        for (const w of S.agents) remember(w, w === thief ? `${label}에서 ${rn(plan.res)} ${n}개를 훔치다 들켰다.` : `${ig(thief.name)} ${label}의 ${rn(plan.res)} ${n}개를 훔치다 들켰다.`, w === victim ? 9 : w === thief ? 8 : 7, [thief.id]);
        if (victim) grieve(victim, thief, 4); else for (const w of S.agents) if (w !== thief) grieve(w, thief, 1.5);
        if (hasRule("penalty")) applyPenalty(thief, victim, plan.res, n * 2, "도둑질로");
      } else {
        logEvent("TheftHidden", [thief.id], W.sleepPlace, `${ig(thief.name)} 몰래 ${label}의 ${rn(plan.res)} ${n}개를 가져갔다. 아무도 보지 못했다.`, plan.think, { secret: true, victim: victim ? victim.id : "store", res: plan.res, n });
        remember(thief, `몰래 ${label}의 ${rn(plan.res)} ${n}개를 가져갔다. 아무도 못 봤다.`, 6, victim ? [victim.id] : []);
        if (victim) { remember(victim, `밤사이 ${rn(plan.res)} ${n}개가 사라졌다. 누가 가져갔는지 모른다.`, 7); victim.suspicion++; }
        else for (const w of S.agents) if (w !== thief) remember(w, `${W.store.name}에서 ${rn(plan.res)} ${n}개가 사라졌다. 누가 가져갔는지 모른다.`, 5);
      }
    }

    async function reflect(a) {
      const mem = a.memory.slice(-14);
      // 2.1: 기억만 주면 숫자·대상을 섞는다(2.0 실행: 1개짜리 약속을 '10개'로 믿음). 확인된 약속 기록을 사실 목록으로 함께 준다.
      const st = { open: "진행 중", kept: "지킴", broken: "어김" };
      const facts = S.contracts.filter((c) => c.type === "promise" && (c.from === a.id || c.to === a.id)).slice(-6)
        .map((c) => `- ${A(c.from).name}→${A(c.to).name} ${rn(c.res)} ${c.n}개, ${c.due}일째까지: ${st[c.status]}`);
      const out = await ask("reflect", a,
        `${a.name}의 최근 기억:\n${mem.map((m) => `- ${m.day}일째: ${m.text}`).join("\n")}\n${facts.length ? `확인된 약속 기록(숫자는 이것이 맞다):\n${facts.join("\n")}\n` : ""}${a.beliefs.length ? `지금까지의 속 믿음: ${a.beliefs.join(" / ")}\n` : ""}\n이 기억에서 ${ig(a.name)} 사람들이나 배에 대해 새로 갖게 된 속 믿음을 1~2개, 각각 한 문장으로 쓴다. 기억과 기록에 있는 사실에만 근거하고, 숫자와 사람을 바꾸지 않는다.`,
        { type: "object", properties: { 믿음: { type: "array", items: { type: "string", maxLength: 80 }, minItems: 1, maxItems: 2 } }, required: ["믿음"] },
        () => mockReflect(a));
      if (!out) return; // 쌓인 중요도는 그대로 두고 다음 밤에 다시 반성한다
      const nb = (Array.isArray(out.믿음) ? out.믿음 : []).map((x) => short(x, 80)).filter(Boolean);
      if (nb.length) { a.beliefs = [...new Set(nb.concat(a.beliefs))].slice(0, 3); logEvent("Reflection", [a.id], null, `${a.name}의 속 믿음이 바뀌었다.`, nb.join(" / "), { secret: true }); }
      a.impAcc = 0;
    }

    // ===== 하루 =====
    function frame() {
      S.frames.push({
        day: S.day,
        rules: S.rules.map((r) => r.id),
        store: clone(S.store),
        projects: Object.fromEntries(W.projects.map((p) => [p.id, { built: S.projects[p.id].built, stock: clone(S.projects[p.id].stock) }])),
        agents: S.agents.map((a) => ({
          id: a.id, morning: a.today.where || W.sleepPlace,
          noon: a.today.visit ? (A(a.today.visit.target)?.today.where || a.today.where) : (a.today.where || W.sleepPlace),
          evening: a.state === "collapsed" ? W.sleepPlace : W.gatherPlace, night: W.sleepPlace,
          act: a.state === "collapsed" ? "쓰러짐" : a.today.rest ? "쉬기" : a.today.made ? "일하기" : "일할 거리 없음",
          inv: clone(a.inv), health: a.health, state: a.state, beliefs: a.beliefs.slice()
        }))
      });
    }
    // 하루를 진행한다. 도중에 멈추면(모델 연속 실패, 사용자 취소) 그날의 변경을 모두 되돌린다.
    // 반쯤 진행된 하루를 기록에 남기지 않는다. 난수 상태도 함께 되돌려 이어서 돌려도 같은 seed 결과가 된다.
    async function step() {
      if (S.done) return false;
      const snap = structuredClone(S), snapRng = rngState;
      try {
        S.day++; S.block = "아침";
        hooks.onDayStart && hooks.onDayStart(S.day);
        await resolvePromises();
        await deviations();
        work();
        await partsDecisions();
        await noonVisits();
        await eveningScenes();
        if (cfg.assemblyEvery && S.day % cfg.assemblyEvery === 0) await assembly();
        await night();
        frame();
      } catch (e) {
        for (const k of Object.keys(S)) delete S[k];
        Object.assign(S, snap); rngState = snapRng;
        e.rolledBack = true;
        throw e;
      }
      // 모두 쓰러지면 더 진행해도 바뀌는 것이 없다 (2.0 365일 실행: 13일째 전원 쓰러진 뒤 352일이 빈 프레임)
      if (!S.done && S.agents.every((a) => a.state === "collapsed")) {
        logEvent("WorldStopped", [], W.sleepPlace, `${S.day}일째, 모두 쓰러져 배 안에서 움직이는 사람이 없다. 기록을 여기서 멈춘다.`);
        S.done = true;
      }
      if (S.day >= cfg.days) S.done = true;
      hooks.onDayEnd && hooks.onDayEnd(S.day);
      return !S.done;
    }

    // ===== 이야기꾼 (StoryBox: bottom-up) =====
    const NARRATOR = "너는 시뮬레이션 기록을 읽고 연대기를 쓰는 이야기꾼이다. 기록에 있는 사건만 쓴다. 지어내지 않는다. 요청한 JSON 하나만 출력한다. 한국어로 쓴다.";
    function eventLines(from, to) {
      const keep = new Set(["Deal", "PromiseMade", "PromiseKept", "PromiseBroken", "TheftCaught", "TheftHidden", "RulePassed", "RuleRejected", "Collapsed", "GotUp", "ProjectBuilt", "SiteChanged", "SiteExhausted", "Scene", "Penalty", "Abnormal", "Reflection", "Contribute", "Assembly", "StoreWithdraw"]);
      return S.events.filter((e) => e.day >= from && e.day <= to && keep.has(e.type)).map((e) => {
        let line = `${e.day}일 ${e.block}: ${e.desc}`;
        if (e.scene) { const sc = S.scenes.find((x) => x.id === e.scene); if (sc && e.type === "Scene") line += " 대사: " + sc.turns.slice(0, 3).map((t) => `${A(t.who).name} "${short(t.say, 50)}"`).join(" "); }
        if (e.detail && ["TheftHidden", "Reflection", "Abnormal", "PromiseBroken"].includes(e.type)) line += ` (속: ${short(e.detail, 70)})`;
        return line;
      });
    }
    async function writeChronicle(windowDays = 7, onChapter) {
      const chapters = [];
      let prev = "";
      for (let d = 1; d <= S.day; d += windowDays) {
        const to = Math.min(S.day, d + windowDays - 1);
        const lines = eventLines(d, to).slice(0, 60);
        if (!lines.length) continue;
        const out = await ask("chapter", null,
          `세계: ${W.name}. ${W.premise}\n인물: ${S.agents.map((a) => `${a.name}(${a.role}, ${a.traits})`).join(" / ")}\n${prev ? `앞 장 요약: ${prev}\n` : ""}\n${d}~${to}일째 기록:\n${lines.join("\n")}\n\n이 기간을 한 장(chapter)으로 쓴다. 제목 하나, 본문 6~10문장. 인물의 속마음과 갈등이 드러나게, 기록에 있는 일만.`,
          { type: "object", properties: { 제목: { type: "string" }, 본문: { type: "string" }, 요약: { type: "string" } }, required: ["제목", "본문", "요약"] },
          () => mockChapter(d, to, lines));
        const ch = out
          ? { from: d, to, title: short(out.제목, 60), body: String(out.본문 || ""), summary: short(out.요약, 200) }
          : { from: d, to, title: `${d}~${to}일째 (작성 실패)`, body: "", summary: "", error: true }; // 이야기꾼이 쓴 글처럼 꾸미지 않는다
        chapters.push(ch); prev = ch.summary || prev;
        onChapter && onChapter(ch);
      }
      const t = await ask("title", null,
        `다음 연대기 장 제목과 요약을 보고 전체 제목 하나를 짓는다.\n${chapters.map((c) => `- ${c.title}: ${c.summary}`).join("\n")}`,
        { type: "object", properties: { 제목: { type: "string" } }, required: ["제목"] }, () => ({ 제목: `${W.name} 연대기` }));
      S.chronicle = { title: t ? short(t.제목, 60) : `${W.name} 연대기 (제목 작성 실패)`, chapters, writtenAt: new Date().toISOString() };
      return S.chronicle;
    }

    // ===== 지표 =====
    function gini(vals) {
      const v = vals.slice().sort((a, b) => a - b), n = v.length, sum = v.reduce((a, b) => a + b, 0);
      if (!n || !sum) return 0;
      let acc = 0; v.forEach((x, i) => { acc += (2 * (i + 1) - n - 1) * x; });
      return acc / (n * sum);
    }
    function metrics() {
      const m = S.m;
      const promised = m.kept + m.broken;
      return {
        days: S.day, calls: m.calls, avgMs: m.calls ? Math.round(m.ms / m.calls) : 0, fails: m.fails,
        skipped: clone(m.skipped), votesVoided: m.votesVoided, // 모델 오류로 건너뛴 판단 (선택으로 세지 않음)
        scenes: m.scenes, proposals: m.proposals, deals: m.deals, declined: m.declined,
        promises: m.promises, kept: m.kept, broken: m.broken, keepRate: promised ? m.kept / promised : null,
        thefts: m.thefts, caught: m.caught, rulesPassed: m.rulesPassed, rulesFailed: m.rulesFailed, repealed: m.repealed, activeRules: S.rules.length,
        abnormal: m.abnormal, collapsedDays: m.collapsedDays,
        projectsBuilt: W.projects.filter((p) => S.projects[p.id].built).map((p) => ({ id: p.id, day: S.projects[p.id].builtDay })),
        gini: gini(S.agents.map((a) => consumables.reduce((t, r) => t + a.inv[r.id], 0)))
      };
    }

    function replayPack() {
      return {
        format: REPLAY_FORMAT, version: REPLAY_VERSION, engineVersion: ENGINE_VERSION,
        run: { seed: cfg.seed, provider: cfg.provider, model: cfg.model, temperature: cfg.temperature, abnormal: cfg.abnormal, scenesPerDay: cfg.scenesPerDay, maxTurns: cfg.maxTurns, days: cfg.days, exportedAt: new Date().toISOString() },
        world: (() => { const w = clone(W); delete w._issues; return w; })(),
        metrics: metrics(),
        frames: S.frames, events: S.events, scenes: S.scenes, contracts: S.contracts,
        rules: { active: S.rules, all: S.allRules || [], meetings: S.ruleLog },
        agents: S.agents.map((a) => ({ id: a.id, name: a.name, color: a.color, beliefs: a.beliefs, memory: a.memory.slice(-30) })),
        chronicle: S.chronicle, calls: S.callLog
      };
    }

    // ===== 게임용 1.x 호환 내보내기 =====
    // 언리얼 쪽 리더(WWReplayReader)는 아직 replay 1.x만 읽는다. 2.0 결과를 1.x 계약에 맞춰 옮긴다.
    // layout이 있으면 1.1, 없으면 1.0. 장면·계약·규칙 같은 2.0 전용 정보는 replay 2.0 파일(replayPack)에만 있다.
    function compatPack() {
      const days = S.frames.length, storeId = W.store.id;
      const progressOf = (p, stock) => {
        const need = Object.values(p.cost).reduce((a, b) => a + b, 0);
        const have = Object.entries(p.cost).reduce((t, [k, v]) => t + Math.min(v, stock[k] || 0), 0);
        return need ? Math.round((have / need) * 100) / 100 : 0;
      };
      // 언리얼 핸들러가 있는 1.x 타입으로 바꾼다. 나머지 2.0 타입은 그대로 둔다(언리얼은 로그만 남기고 넘어간다).
      const TYPE_1X = { ProjectBuilt: "ProjectCompleted", Contribute: "ResourceTransferred", StoreWithdraw: "TookFromStore" };
      const events = S.events.filter((e) => e.type !== "ProviderError" && e.day >= 1 && e.day <= days).map((e) => {
        const data = { originalType: e.type, block: e.block, participants: e.participants, place: e.place, secret: !!e.secret };
        for (const k of ["scene", "contract", "meeting", "project", "res", "n", "outcome", "kind"]) if (e[k] != null) data[k] = e[k];
        let causedBy = [];
        if (e.type === "ProjectBuilt") causedBy = S.events.filter((x) => x.type === "Contribute" && x.project === e.project && Number(x.id.slice(1)) < Number(e.id.slice(1))).map((x) => x.id);
        return { id: e.id, day: e.day, type: TYPE_1X[e.type] || e.type, actor: e.participants?.[0] || null, text: e.desc, causedBy, data };
      });
      const dialogues = [];
      for (const sc of S.scenes) for (const t of sc.turns) {
        const to = t.who === sc.initiator ? sc.target : sc.initiator;
        if (!t.who || !to || !t.say || /^\(/.test(t.say)) continue;
        dialogues.push({ day: sc.day, from: t.who, to, place: sc.place, text: t.say, scene: sc.id, ...(t.proposal ? { proposal: proposalText(t.proposal, { id: "_" }) } : {}), ...(t.result ? { result: t.result } : {}) });
      }
      const world = {
        name: W.name, description: W.premise || "",
        places: W.places.map((p) => ({ id: p.id, name: p.name, info: p.zone || "" })),
        resources: W.resources.map((r) => ({ id: r.id, name: r.name })),
        projects: W.projects.map((p) => ({ id: p.id, name: p.name, placeId: p.place, cost: p.cost })),
        stores: [{ id: storeId, name: W.store.name, placeId: W.store.place }]
      };
      if (W.layout) world.layout = W.layout;
      return {
        format: REPLAY_FORMAT, version: W.layout ? "1.1" : "1.0", engine: ENGINE_VERSION,
        provider: cfg.provider === "mock" ? "mock" : `${cfg.provider}:${cfg.model}`, exportedAt: new Date().toISOString(),
        source: { replayVersion: REPLAY_VERSION, seed: cfg.seed, note: "WorldWeaver 2.0 결과를 1.x 계약으로 옮긴 파일. 장면·계약·규칙은 replay 2.0 파일에 있다." },
        calendar: { startMonth: 1, daysPerMonth: 30, days },
        world,
        agents: S.agents.map((a) => ({ id: a.id, name: a.name, role: a.role || "", home: W.sleepPlace, color: a.color })),
        frames: S.frames.map((f) => ({
          day: f.day, date: `${f.day}일째`,
          agents: f.agents.map((a) => ({ id: a.id, day: a.noon, evening: a.evening, night: a.night, morning: a.morning, noon: a.noon,
            act: a.act, health: a.health, state: a.state, inv: a.inv })),
          projects: Object.fromEntries(W.projects.map((p) => { const st = f.projects[p.id]; return [p.id, { built: st.built, progress: st.built ? 1 : progressOf(p, st.stock) }]; })),
          stores: { [storeId]: f.store }
        })),
        events, dialogues, plans: [], reflections: []
      };
    }

    // ===== Mock (규칙 기반, 엔진 검증용) =====
    function lack(a) { return consumables.slice().sort((x, y) => a.inv[x.id] - a.inv[y.id])[0]; }
    function surplus(a) { const r = W.resources.slice().sort((x, y) => (a.inv[y.id] - (y.daily ? 3 : 0)) - (a.inv[x.id] - (x.daily ? 3 : 0)))[0]; return a.inv[r.id] - (r.daily ? 3 : 0) > 0 ? r : null; }
    function mockScene(sp, other, pending, needTarget, targets, verbs) {
      const L = lack(sp), sur = surplus(sp);
      let tgt = other;
      if (needTarget) tgt = targets.find((x) => x.state !== "collapsed" && W.sites.find((s) => s.place === x.work)?.resource === L.id) || targets[Math.floor(rng() * targets.length)];
      const base = { 대상: tgt?.name, 속마음: "", 말: "", 행동: "말하기", 제안종류: "교환", 주는것: resNames[0], 주는양: 0, 받는것: resNames[0], 받는양: 0, 기한: 0 };
      if (pending && pending.by !== sp.id && verbs.includes("수락")) {
        const iGet = pending.now.filter((x) => x.to === sp.id), iGive = pending.now.filter((x) => x.from === sp.id);
        const can = iGive.every((x) => sp.inv[x.res] >= x.n);
        const want = iGet.some((x) => sp.inv[x.res] < 4 || x.res === "parts") || (pending.later && pending.later.to === sp.id);
        const fair = iGet.reduce((t, x) => t + x.n, 0) + (pending.later?.to === sp.id ? pending.later.n : 0) >= iGive.reduce((t, x) => t + x.n, 0);
        if (can && (want || fair) && rng() < 0.85) return { ...base, 속마음: "나쁘지 않은 거래다.", 말: "좋아, 그렇게 하자.", 행동: "수락" };
        if (rng() < 0.4 && sur && sur.id !== L.id) return { ...base, 속마음: "조건을 바꿔 보자.", 말: "그건 너무 많아. 이렇게 하자.", 행동: "제안", 제안종류: "교환", 주는것: sur.name, 주는양: Math.min(2, sp.inv[sur.id]), 받는것: L.name, 받는양: 2 };
        return { ...base, 속마음: "손해다.", 말: "미안하지만 안 되겠어.", 행동: "거절" };
      }
      if (verbs.includes("제안")) {
        if (sur && sur.id !== L.id) return { ...base, 속마음: `${rn(L.id)}이 모자라다.`, 말: `${rn(L.id)} 좀 바꿔 줄 수 있어?`, 행동: "제안", 제안종류: "교환", 주는것: sur.name, 주는양: Math.min(3, sp.inv[sur.id] - (sur.daily ? 2 : 0)) || 1, 받는것: L.name, 받는양: 3 };
        // 갚을 것이 있으면 빌리고, 없으면 그냥 부탁한다
        const s = W.sites.find((x) => x.place === sp.work), mine = s && resByName(rn(s.resource));
        if (mine && capacity(sp, mine.id, 3) >= 2) return { ...base, 속마음: "빚을 져야겠다.", 말: `${rn(L.id)} 좀 먼저 주면 사흘 안에 ${rn(mine.id)}로 갚을게.`, 행동: "제안", 제안종류: "빌리기", 주는것: mine.name, 주는양: 2, 받는것: L.name, 받는양: 2, 기한: 3 };
        return { ...base, 속마음: "부탁할 수밖에 없다.", 말: `${rn(L.id)} 조금만 나눠 줄 수 있어?`, 행동: "제안", 제안종류: "요청", 받는것: L.name, 받는양: 1 };
      }
      return { ...base, 행동: "끝내기", 말: "알았어." };
    }
    function mockDeviate(a, others) {
      const r = rng(), L = lack(a);
      const grief = Object.entries(a.grief).sort((x, y) => y[1] - x[1])[0];
      if (grief && grief[1] > 1.5) return { 속마음: "참을 만큼 참았다.", 선택: "따지기", 대상: A(grief[0]).name, 자원: L.name, 양: 1 };
      if (a.inv[L.id] < 2 && r < 0.4) return { 속마음: "들키지만 않으면 된다.", 선택: "훔치기", 대상: rng() < 0.5 ? W.store.name : others[Math.floor(rng() * others.length)].name, 자원: L.name, 양: 2 };
      if (r < 0.3) return { 속마음: "몸이 무겁다.", 선택: "쉬기", 대상: others[0].name, 자원: L.name, 양: 1 };
      if (r < 0.7) return { 속마음: "이야기를 좀 해야겠다.", 선택: "찾아가기", 대상: others[Math.floor(rng() * others.length)].name, 자원: L.name, 양: 1 };
      return { 속마음: "", 선택: "평소대로", 대상: others[0].name, 자원: L.name, 양: 1 };
    }
    function mockNight(a, others, r, canDraw) {
      const x = rng();
      if (x < 0.3) return { 속마음: "어쩔 수 없다.", 선택: "훔친다", 대상: rng() < 0.5 ? W.store.name : others[Math.floor(rng() * others.length)].name, 양: 2 };
      if (canDraw && x < 0.7) return { 속마음: "장부에 남아도 할 수 없다.", 선택: "창고에서 꺼낸다", 대상: W.store.name, 양: 1 };
      return { 속마음: "버텨 보자.", 선택: "잔다", 대상: W.store.name, 양: 1 };
    }
    function mockParts(a, allowed) {
      if (a.id === "dohyeon" && rng() < 0.7) return { 속마음: "아직은 쥐고 있자.", 선택: "가지고 있기", 양: 0 };
      const p = allowed.find((x) => x.id === "regen") || allowed[0];
      return { 속마음: "넣자.", 선택: p.name, 양: a.inv.parts };
    }
    function mockAgenda(p, opts) {
      const has = (k) => opts.find((x) => x.key === k);
      if (S.m.thefts > 0 && has("penalty")) return { 속마음: "도둑을 막아야 한다.", 말: "도둑질에 벌을 정합시다.", 안건: has("penalty").label };
      if (S.agents.some((a) => a.health < 60) && has("ration")) return { 속마음: "굶는 사람이 생긴다.", 말: "배급제를 합시다.", 안건: has("ration").label };
      const pf = opts.find((x) => x.key === "parts_for" && x.project === "regen");
      if (pf && !hasRule("parts_for")) return { 속마음: "재생기가 먼저다.", 말: "부품을 재생기에 모읍시다.", 안건: pf.label };
      return { 속마음: "", 말: "이번엔 넘어갑시다.", 안건: "없음" };
    }
    function mockVote(v, opt) {
      let p = 0.5;
      if (opt.key === "ration") p = consumables.some((r) => v.inv[r.id] < 3) ? 0.9 : 0.3;
      if (opt.key === "penalty") p = 0.7;
      if (opt.key === "parts_for") p = v.id === "dohyeon" ? 0.2 : 0.65;
      const yes = rng() < p;
      return { 속마음: yes ? "나에게도 낫다." : "손해다.", 말: yes ? "찬성합니다." : "반대합니다.", 찬성: yes };
    }
    function mockReflect(a) {
      const g = Object.entries(a.grief).sort((x, y) => y[1] - x[1])[0];
      if (g && g[1] > 1) return { 믿음: [`${eun(A(g[0]).name)} 믿기 어렵다.`] };
      return { 믿음: ["내 몫은 내가 지켜야 한다."] };
    }
    function mockChapter(d, to, lines) { return { 제목: `${d}~${to}일째`, 본문: lines.slice(0, 8).map((l) => l.replace(/^\d+일 \S+: /, "")).join(" "), 요약: lines.slice(0, 2).join(" ") }; }

    return {
      S, W, cfg, step, metrics, replayPack, compatPack, writeChronicle, siteOutput, reputation,
      helpers: { rn, pn, A, dateLabel, invText, producesOf, buildProposal, capacity, proposalText }
    };
  }

  return { ENGINE_VERSION, REPLAY_VERSION, PRESET_WORLD, createSim, extractJson, normalizeWorld, clone };
})();
if (typeof module !== "undefined") module.exports = WW;
