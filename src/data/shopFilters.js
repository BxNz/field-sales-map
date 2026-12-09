import { hasCoords } from "./useShops";
import { needsAppt, statusOf } from "../lib/statuses";

// วันนี้ตามเวลาเครื่อง รูปแบบ YYYY-MM-DD
export const todayStr = () => new Date().toLocaleDateString("sv-SE");

// นัดถึงกำหนด = สถานะนัด และวันนัด <= วันนี้ (สเปกหัวข้อ 4)
export const isDue = (s) =>
  Boolean(needsAppt(s.status) && s.apptDate && s.apptDate <= todayStr());

export const DEFAULT_FILTERS = {
  q: "",
  area: "",
  area2: "",
  sales: "",
  type: "",
  due: false, // เฉพาะนัดถึงกำหนด
  gps: "all", // all | yes | no
};

export const SORTS = [
  { key: "name", label: "ຊື່ຮ້ານ" },
  { key: "stale", label: "ບໍ່ໄດ້ເຂົ້າຫາດົນສຸດ" },
  { key: "appt", label: "ວັນນັດໃກ້ສຸດ" },
  { key: "stage", label: "ຕາມຂັ້ນຕອນ" },
];

export function uniqueValues(shops, field) {
  return [...new Set(shops.map((s) => s[field]).filter(Boolean))].sort((a, b) =>
    String(a).localeCompare(String(b), "th"),
  );
}

export function countActiveFilters(f, statuses) {
  return (
    (f.area || f.area2 ? 1 : 0) +
    (f.sales ? 1 : 0) +
    (f.type ? 1 : 0) +
    (f.due ? 1 : 0) +
    (f.gps !== "all" ? 1 : 0) +
    (statuses?.size ? 1 : 0)
  );
}

export function applyFilters(shops, f, statuses) {
  const needle = f.q.trim().toLowerCase();
  const areas = [f.area, f.area2].filter(Boolean);
  return shops.filter((s) => {
    if (statuses?.size && !statuses.has(s.status || "wait")) return false;
    if (areas.length && !areas.includes(s.area)) return false;
    if (f.sales && s.sales !== f.sales) return false;
    if (f.type && s.type !== f.type) return false;
    if (f.due && !isDue(s)) return false;
    if (f.gps === "yes" && !hasCoords(s)) return false;
    if (f.gps === "no" && hasCoords(s)) return false;
    if (!needle) return true;
    return [s.name, s.phone, s.address, s.code, s.area]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(needle));
  });
}

const ms = (t) => t?.toMillis?.() ?? 0; // Firestore Timestamp -> ms (ไม่เคยเข้าหา = 0)
const byName = (a, b) =>
  String(a.name ?? "").localeCompare(String(b.name ?? ""), "th");

export function sortShops(list, key) {
  const arr = [...list];
  switch (key) {
    case "stale": // ไม่เคยเข้าหา/นานสุดขึ้นก่อน
      return arr.sort(
        (a, b) => ms(a.lastVisit) - ms(b.lastVisit) || byName(a, b),
      );
    case "appt": // มีวันนัดขึ้นก่อน เรียงใกล้สุด
      return arr.sort((a, b) => {
        const A = a.apptDate || "9999",
          B = b.apptDate || "9999";
        return A.localeCompare(B) || byName(a, b);
      });
    case "stage":
      return arr.sort(
        (a, b) =>
          statusOf(a.status).order - statusOf(b.status).order || byName(a, b),
      );
    default:
      return arr.sort(byName);
  }
}

export function distanceKm(from, shop) {
  if (!from || !hasCoords(shop)) return null;
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const lat1 = radians(from.lat);
  const lat2 = radians(shop.lat);
  const deltaLat = lat2 - lat1;
  const deltaLng = radians(shop.lng - from.lng);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function prioritizeNearbyShops(list, center, radiusKm) {
  if (!center) return list;
  return list
    .map((shop, index) => ({
      shop,
      index,
      distance: distanceKm(center, shop),
    }))
    .sort((a, b) => {
      const aHasDistance = a.distance !== null;
      const bHasDistance = b.distance !== null;
      if (!aHasDistance || !bHasDistance) {
        return aHasDistance === bHasDistance
          ? a.index - b.index
          : aHasDistance
            ? -1
            : 1;
      }

      const aIsNearby = a.distance <= radiusKm;
      const bIsNearby = b.distance <= radiusKm;
      if (aIsNearby !== bIsNearby) return aIsNearby ? -1 : 1;
      if (aIsNearby) return a.distance - b.distance || a.index - b.index;
      return a.index - b.index;
    })
    .map(({ shop }) => shop);
}
