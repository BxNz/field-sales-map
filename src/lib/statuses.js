// ตารางสถานะร้านค้าไฟล์เดียว (ตามสเปกหัวข้อ 3)
// ห้ามเขียนชื่อสถานะกระจายในโค้ดส่วนอื่น ให้อ้างผ่านไฟล์นี้เท่านั้น
export const STATUSES = [
  { key: "wait",       label: "ລໍຖ້າຕິດຕໍ່",            color: "#7b8494", order: 1 },
  { key: "contacted",  label: "ຕິດຕໍ່ແລ້ວ",           color: "#2f6fdb", order: 2 },
  { key: "interested", label: "ສົນໃຈ",                color: "#7c4dcc", order: 3 },
  { key: "registered", label: "ບັນທຶກໃນລະບົບ",      color: "#c026a3", order: 4 },
  { key: "appt_collect", label: "ນັດວັນເກັບຂໍ້ມູນ",    color: "#d97706", order: 5, needsAppt: true },
  { key: "collected",  label: "ເກັບຂໍ້ມູນ",           color: "#0f9488", order: 6, clearsAppt: true },
  { key: "appt_live",  label: "ນັດວັນຂຶ້ນລະບົບ",       color: "#ea580c", order: 7, needsAppt: true },
  { key: "live",       label: "ຂຶ້ນລະບົບ",             color: "#15803d", order: 8, final: true },
  // สถานะทางออก เปลี่ยนกลับได้ ไม่นับในลำดับ 1–8
  { key: "declined",   label: "ບໍ່ສົນໃຈ",              color: "#dc2626", order: 99, exit: true },
];

export const DEFAULT_STATUS = "wait";

const byKey = Object.fromEntries(STATUSES.map((s) => [s.key, s]));
const byLabel = Object.fromEntries(STATUSES.map((s) => [s.label, s]));

export const statusOf = (key) => byKey[key] ?? byKey[DEFAULT_STATUS];
export const statusFromLabel = (label) =>
  byLabel[String(label ?? "").trim()] ?? byKey[DEFAULT_STATUS];
export const needsAppt = (key) => Boolean(byKey[key]?.needsAppt);

// ปุ่มลัด "ย้ายไปขั้นถัดไป" (ข้ามสถานะทางออก)
export function nextStatusKey(key) {
  const main = STATUSES.filter((s) => !s.exit);
  const i = main.findIndex((s) => s.key === key);
  return i >= 0 && i < main.length - 1 ? main[i + 1].key : null;
}
