import { collection, deleteDoc, doc, getDocs, query, where, writeBatch } from "firebase/firestore";
import { db } from "../lib/firebase";
import { removePhotosForVisit } from "../lib/photoQueue";

const BATCH = 400;

// ประวัติการเข้าหาทั้งหมดของร้าน (ใช้นับก่อนลบและส่งต่อให้ deleteShopCascade)
export async function listShopVisits(shopId) {
  const snap = await getDocs(query(collection(db, "visits"), where("shopId", "==", shopId)));
  return snap.docs.map((d) => d.ref);
}

// ลบประวัติก่อน แล้วลบร้านเป็นลำดับสุดท้าย: ถ้าพังกลางทาง ร้านยังอยู่ กดลบซ้ำได้
// (ไม่ปล่อยประวัติค้างโดยไม่มีร้าน เพราะจะทำให้ตัวเลข ▲▼ ใน Funnel เพี้ยน)
// หมายเหตุ: ไฟล์รูปใน Storage ไม่ถูกลบ (กฎ Storage ไม่ให้ลบจากแอป)
export async function deleteShopCascade(shopId, visitRefs) {
  for (let i = 0; i < visitRefs.length; i += BATCH) {
    const batch = writeBatch(db);
    visitRefs.slice(i, i + BATCH).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  await deleteDoc(doc(db, "shops", shopId));
  // รูปที่ค้างในคิวของเครื่องนี้และผูกกับประวัติที่เพิ่งลบ ไม่ต้องส่งอีก
  await Promise.all(visitRefs.map((r) => removePhotosForVisit(r.id).catch(() => {})));
}
