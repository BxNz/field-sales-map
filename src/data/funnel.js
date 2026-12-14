import { STATUSES } from "../lib/statuses";

// ຂັ້ນຫຼັກ 1–10 (ບໍ່ລວມສະຖານະທາງອອກ)
export const MAIN = STATUSES.filter((s) => !s.exit);

const rankOf = (key) => MAIN.find((s) => s.key === key)?.order ?? 0; // declined = 0 (นอก funnel)
const hasPin = (s) =>
  typeof s.lat === "number" && typeof s.lng === "number" &&
  Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

// shops: ร้านทั้งหมด, visits: การเข้าหาในช่วงที่เลือก
// counts[k]  = จำนวนร้านที่อยู่สถานะ k ตอนนี้
// cum[k]     = Σ จำนวนร้านที่ไปถึงขั้น k หรือไกลกว่า
// dCount/dCum = การเปลี่ยนสุทธิในช่วงที่เลือก (นับจาก from → to ของแต่ละ visit)
export function computeFunnel(shops, visits) {
  const exits = STATUSES.filter((s) => s.exit);
  const counts = Object.fromEntries(exits.map((s) => [s.key, 0]));
  const cum = {};
  const dCount = Object.fromEntries(exits.map((s) => [s.key, 0]));
  const dCum = {};
  for (const s of MAIN) {
    counts[s.key] = 0;
    cum[s.key] = 0;
    dCount[s.key] = 0;
    dCum[s.key] = 0;
  }

  let noGps = 0;
  for (const sh of shops) {
    const key = sh.status || "wait";
    if (key in counts) counts[key] += 1;
    const r = rankOf(key);
    for (const s of MAIN) if (r >= s.order) cum[s.key] += 1;
    if (!hasPin(sh)) noGps += 1;
  }

  const today = startOfToday();
  const visitedToday = new Set();
  let visitsToday = 0;
  for (const v of visits) {
    const ms = v.ts?.toMillis?.() ?? 0;
    if (ms >= today) {
      visitedToday.add(v.shopId);
      visitsToday += 1;
    }
    const from = v.from || "wait";
    const to = v.to || "wait";
    if (from === to) continue;
    if (from in dCount) dCount[from] -= 1;
    if (to in dCount) dCount[to] += 1;
    const rf = rankOf(from);
    const rt = rankOf(to);
    for (const s of MAIN) dCum[s.key] += (rt >= s.order ? 1 : 0) - (rf >= s.order ? 1 : 0);
  }

  const total = shops.length;
  return {
    total, counts, cum, dCount, dCum, noGps,
    declined: counts.declined ?? 0,
    shopsToday: visitedToday.size,
    visitsToday,
    livePct: total ? (cum.live / total) * 100 : 0,
  };
}
