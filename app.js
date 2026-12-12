"use strict";

const MAX_PER_CELL = 3;
let festivals = [];
let view = new Date();
view.setDate(1);
let selected = null;

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 따옴표·줄바꿈이 들어간 CSV를 처리하는 간단한 파서
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function toFestivals(rows) {
  const head = rows[0];
  return rows.slice(1).map((r) => {
    const o = {};
    head.forEach((h, i) => (o[h.trim()] = (r[i] || "").trim()));
    o.region = (o["제공기관명"] || "기타").split(" ")[0];
    o.start = o["축제시작일자"];
    o.end = o["축제종료일자"] || o.start;
    if (o.end < o.start) o.end = o.start;
    return o;
  }).filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.start) && o["축제명"]);
}

function filtered() {
  const region = $("region").value;
  const from = $("from").value;
  const to = $("to").value;
  return festivals.filter((f) =>
    (!region || f.region === region) &&
    (!from || f.end >= from) &&
    (!to || f.start <= to));
}

function render() {
  const y = view.getFullYear(), m = view.getMonth();
  $("title").textContent = `${y}년 ${m + 1}월`;
  const grid = $("grid");
  grid.textContent = "";
  ["일", "월", "화", "수", "목", "금", "토"].forEach((d) => {
    const el = document.createElement("div");
    el.className = "dow";
    el.textContent = d;
    grid.appendChild(el);
  });

  const list = filtered();
  const first = new Date(y, m, 1);
  const startDate = new Date(y, m, 1 - first.getDay());
  const weeks = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7);
  const todayStr = ymd(new Date());
  let shown = new Set();

  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const ds = ymd(d);
    const cell = document.createElement("div");
    cell.className = "cell" + (d.getMonth() !== m ? " other" : "") + (ds === todayStr ? " today" : "");
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = d.getDate();
    cell.appendChild(num);

    const todays = list.filter((f) => f.start <= ds && ds <= f.end);
    todays.slice(0, MAX_PER_CELL).forEach((f) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ev" + (f === selected ? " sel" : "");
      b.textContent = f["축제명"];
      b.title = f["축제명"];
      b.addEventListener("click", () => { selected = f; showDetail(f); render(); });
      cell.appendChild(b);
    });
    if (todays.length > MAX_PER_CELL) {
      const more = document.createElement("div");
      more.className = "more";
      more.textContent = `+${todays.length - MAX_PER_CELL}개 더`;
      cell.appendChild(more);
    }
    if (d.getMonth() === m) todays.forEach((f) => shown.add(f));
    grid.appendChild(cell);
  }
  $("status").textContent = `이번 달 축제 ${shown.size}건 (전체 ${list.length}건)`;
}

function showDetail(f) {
  const box = $("detail");
  box.textContent = "";
  const h = document.createElement("h3");
  h.textContent = f["축제명"];
  box.appendChild(h);
  const dl = document.createElement("dl");
  const place = [f["개최장소"], f["소재지도로명주소"] || f["소재지지번주소"]].filter(Boolean).join(" / ");
  const rows = [
    ["기간", f.start === f.end ? f.start : `${f.start} ~ ${f.end}`],
    ["장소", place],
    ["지역", f["제공기관명"]],
    ["내용", f["축제내용"]],
    ["주관", f["주관기관명"]],
    ["문의", f["전화번호"]],
  ];
  rows.forEach(([k, v]) => {
    if (!v) return;
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    dl.append(dt, dd);
  });
  const url = f["홈페이지주소"];
  if (/^https?:\/\//i.test(url)) {
    const dt = document.createElement("dt"); dt.textContent = "홈페이지";
    const dd = document.createElement("dd");
    const a = document.createElement("a");
    a.href = url; a.textContent = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    dd.appendChild(a);
    dl.append(dt, dd);
  }
  box.appendChild(dl);
}

// 선택한 지역을 URL(?region=)에 저장해 새로고침·링크 공유 후에도 유지
function saveRegion() {
  const p = new URLSearchParams(location.search);
  const r = $("region").value;
  if (r) p.set("region", r); else p.delete("region");
  const q = p.toString();
  history.replaceState(null, "", q ? "?" + q : location.pathname);
}

// 현재 달에 (필터된) 축제가 없으면 가장 가까운 축제가 있는 달로 이동
function jumpToFestivalMonth() {
  const list = filtered();
  if (!list.length) return;
  const y = view.getFullYear(), m = view.getMonth();
  const monthStart = ymd(new Date(y, m, 1));
  const monthEnd = ymd(new Date(y, m + 1, 0));
  if (list.some((f) => f.start <= monthEnd && f.end >= monthStart)) return;
  const base = new Date(y, m, 1).getTime();
  let best = null, bestDist = Infinity;
  list.forEach((f) => {
    const target = f.end < monthStart ? f.end : f.start;
    const dist = Math.abs(new Date(target + "T00:00:00").getTime() - base);
    if (dist < bestDist) { bestDist = dist; best = target; }
  });
  if (best) { view = new Date(best + "T00:00:00"); view.setDate(1); }
}

function onRegionChange() {
  saveRegion();
  jumpToFestivalMonth();
  render();
}

function goToFilterStart() {
  const from = $("from").value;
  if (from) { view = new Date(from + "T00:00:00"); view.setDate(1); }
}

function init() {
  $("prev").addEventListener("click", () => { view.setMonth(view.getMonth() - 1); render(); });
  $("next").addEventListener("click", () => { view.setMonth(view.getMonth() + 1); render(); });
  $("today").addEventListener("click", () => { view = new Date(); view.setDate(1); render(); });
  $("region").addEventListener("change", onRegionChange);
  $("from").addEventListener("change", () => { goToFilterStart(); render(); });
  $("to").addEventListener("change", render);
  $("reset").addEventListener("click", () => {
    $("region").value = ""; $("from").value = ""; $("to").value = ""; saveRegion(); render();
  });

  fetch("data/festivals.csv")
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((text) => {
      festivals = toFestivals(parseCSV(text));
      const counts = new Map();
      festivals.forEach((f) => counts.set(f.region, (counts.get(f.region) || 0) + 1));
      [...counts.keys()].sort((a, b) => a.localeCompare(b, "ko")).forEach((r) => {
        const o = document.createElement("option");
        o.value = r;
        o.textContent = `${r} (${counts.get(r)})`;
        $("region").appendChild(o);
      });
      $("region").firstElementChild.textContent = `전체 (${festivals.length})`;
      const saved = new URLSearchParams(location.search).get("region");
      if (saved && counts.has(saved)) { $("region").value = saved; jumpToFestivalMonth(); }
      render();
    })
    .catch(() => {
      $("status").textContent = "축제 데이터를 불러오지 못했습니다. 로컬 서버로 열어 주세요 (README 참고).";
      render();
    });
}

init();
