import { collection, doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { settle } from "./offline";

const clean = (v) => String(v ?? "").trim();

function fields(values) {
  return {
    code: clean(values.code),
    name: clean(values.name),
    phone: clean(values.phone), // เก็บเป็นข้อความเสมอ (เลข 0 นำหน้า)
    address: clean(values.address),
    area: clean(values.area),
    sales: clean(values.sales),
    type: clean(values.type),
    apptDate: clean(values.apptDate),
    pos: ["yes", "no"].includes(values.pos) ? values.pos : "unknown",
    posNote: values.pos === "yes" ? clean(values.posNote) : "",
    hasBranches: ["yes", "no"].includes(values.hasBranches) ? values.hasBranches : "unknown",
    branchNote: values.hasBranches === "yes" ? clean(values.branchNote) : "",
    lat: values.lat ?? null,
    lng: values.lng ?? null,
  };
}

// เพิ่มร้านใหม่ สถานะเริ่มต้น wait; คืน { id, result }
export async function createShop(values, uid) {
  const ref = doc(collection(db, "shops"));
  const result = await settle(
    setDoc(ref, {
      ...fields(values),
      status: "wait",
      lastVisit: null,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  return { id: ref.id, result };
}

// ແກ້ຂໍ້ມູນຮ້ານ ແລະ ວັນນັດ; ສະຖານະ/lastVisit ປ່ຽນຜ່ານຟອມບັນທຶກເຂົ້າພົບເທົ່ານັ້ນ
export function updateShop(id, values, uid) {
  return settle(
    updateDoc(doc(db, "shops", id), {
      ...fields(values),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    })
  );
}
