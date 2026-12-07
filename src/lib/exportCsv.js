import { collection, getDocs } from "firebase/firestore";
import { db } from "../lib/firebase";
import { downloadCsv, stamp, toCsv } from "../lib/csv";
import { statusOf } from "../lib/statuses";

const fmt = (t) => {
  const d = t?.toDate?.();
  if (!d) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const text = (v) => (v ? { text: v } : "");

// รายชื่อร้านพร้อมสถานะปัจจุบัน (เรียงตามชื่อ)
export function exportShopsCsv(shops) {
  const rows = [
    ["ລະຫັດຮ້ານ", "ຊື່ຮ້ານ", "ເບີໂທ", "ທີ່ຢູ່/ບ້ານ", "ພື້ນທີ່/ເມືອງ", "ປະເພດຮ້ານ", "ສາຍຂາຍ",
     "Latitude", "Longitude", "ສະຖານະ", "ວັນນັດ", "ເຂົ້າພົບລ່າສຸດ"],
    ...[...shops]
      .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""), "th"))
      .map((s) => [
        text(s.code), s.name, text(s.phone), s.address, s.area, s.type, s.sales,
        s.lat ?? "", s.lng ?? "", statusOf(s.status).label, s.apptDate || "", fmt(s.lastVisit),
      ]),
  ];
  downloadCsv(`shops-${stamp()}.csv`, toCsv(rows));
  return shops.length;
}

// ประวัติการเข้าหาทั้งหมด (ดึงสดจาก Firestore ครั้งเดียว) เรียงใหม่ -> เก่า
export async function exportVisitsCsv(shops, users) {
  const codeById = Object.fromEntries(shops.map((s) => [s.id, s.code || ""]));
  const snap = await getDocs(collection(db, "visits"));
  const visits = snap.docs
    .map((d) => d.data())
    .sort((a, b) => (b.ts?.toMillis?.() ?? 0) - (a.ts?.toMillis?.() ?? 0));
  const rows = [
    ["ວັນເວລາ", "ຮ້ານ", "ຜູ້ບັນທຶກ", "ຈາກສະຖານະ", "ເປັນສະຖານະ", "ວັນນັດ", "ໝາຍເຫດ", "ລະຫັດຮ້ານ"],
    ...visits.map((v) => [
      fmt(v.ts), v.shopName, users[v.by] || v.by, statusOf(v.from).label, statusOf(v.to).label,
      v.apptDate || "", v.note || "", text(codeById[v.shopId]),
    ]),
  ];
  downloadCsv(`visits-${stamp()}.csv`, toCsv(rows));
  return visits.length;
}

// แม่แบบไฟล์นำเข้า (หัวคอลัมน์ + ตัวอย่าง 1 แถว)
export function downloadImportTemplate() {
  const rows = [
    ["ລະຫັດຮ້ານ", "ຊື່ຮ້ານ *", "ເບີໂທ", "ທີ່ຢູ່/ບ້ານ", "ພື້ນທີ່/ເມືອງ", "ປະເພດຮ້ານ", "ສາຍຂາຍ", "ພິກັດ (lat,lng)", "ສະຖານະ"],
    [text("S001"), "ຮ້ານຕົວຢ່າງ", text("020 5555 1234"), "ບ້ານຕົວຢ່າງ", "ຈັນທະບູລີ", "ຮ້ານຂາຍຂອງຊຳ", "Sales1", "17.9757, 102.6331", "ລໍຖ້າຕິດຕໍ່"],
  ];
  downloadCsv("shop_import_template.csv", toCsv(rows));
}
