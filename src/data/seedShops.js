import {
  collection, doc, getDocs, query, serverTimestamp, where, writeBatch,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { STATUSES, needsAppt } from "../lib/statuses";

// ข้อมูลตัวอย่างสำหรับทดสอบแผนที่ (ทุกร้านมี sample: true ลบทิ้งได้ในปุ่มเดียว)
const AREAS = [
  { name: "ຈັນທະບູລີ", lat: 17.9667, lng: 102.612 },
  { name: "ສີສັດຕະນາກ", lat: 17.956, lng: 102.635 },
  { name: "ໄຊເສດຖາ", lat: 17.97, lng: 102.65 },
  { name: "ສີໂຄດຕະບອງ", lat: 17.989, lng: 102.585 },
  { name: "ຫາດຊາຍຟອງ", lat: 17.93, lng: 102.59 },
  { name: "ໄຊທານີ", lat: 18.03, lng: 102.63 },
];
const NAMES = [
  "ສຸມິດສາ", "ມາລີ", "ແກ້ວມະນີ", "ດາວເຮືອງ", "ວັນນາ", "ບຸນມາ", "ຄຳຜຸຍ", "ສົມພອນ",
  "ນາງແພງ", "ຈັນສະຫວັນ", "ທອງໃບ", "ເພັດສະໝອນ", "ວິໄລ", "ຄູນແກ້ວ", "ສີມອນ",
];
const TYPES = ["ຮ້ານຍາ", "ຮ້ານຊຳ", "ຮ້ານອາຫານ", "ຮ້ານກາເຟ", "ມິນິມາດ"];
// ถ่วงน้ำหนักให้ "รอติดต่อ" เยอะ เหมือนใช้งานจริง
const WEIGHTED = [
  "wait", "wait", "wait", "wait", "contacted", "contacted", "interested", "interested_medium",
  "registered", "appt_collect", "collected", "appt_live", "live", "declined",
];

const pad = (n) => String(n).padStart(2, "0");
const dateStr = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const pick = (arr, i) => arr[i % arr.length];
const jitter = (i, k) => (((i * 7919 + k * 104729) % 1000) / 1000 - 0.5) * 0.024;

export async function seedSampleShops(uid, count = 40) {
  const batch = writeBatch(db);
  const known = new Set(STATUSES.map((s) => s.key));
  for (let i = 0; i < count; i++) {
    const area = pick(AREAS, i);
    const status = pick(WEIGHTED, i * 5 + 2);
    const noGps = i % 11 === 10; // บางร้านไม่มีพิกัด
    batch.set(doc(collection(db, "shops")), {
      code: `S${String(i + 1).padStart(3, "0")}`,
      name: `ຮ້ານ ${pick(NAMES, i * 3)} ${pick(NAMES, i * 7 + 1)}`,
      phone: `020 5${String(100 + ((i * 37) % 900))} ${String(1000 + ((i * 91) % 9000))}`,
      address: `ບ້ານ ${pick(NAMES, i)} ເມືອງ${area.name}`,
      area: area.name,
      type: pick(TYPES, i),
      sales: `Sales${(i % 4) + 1}`,
      lat: noGps ? null : +(area.lat + jitter(i, 1)).toFixed(6),
      lng: noGps ? null : +(area.lng + jitter(i, 2)).toFixed(6),
      status: known.has(status) ? status : "wait",
      // วันนัดมีทั้งเลยกำหนดและล่วงหน้า เพื่อทดสอบสีแดง
      apptDate: needsAppt(status) ? dateStr((i % 5) - 2) : "",
      lastVisit: null,
      sample: true,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function deleteSampleShops() {
  const snap = await getDocs(query(collection(db, "shops"), where("sample", "==", true)));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  return snap.size;
}
