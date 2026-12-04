import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../lib/firebase";
import { buildPlan, guessMapping } from "./importPlan";

export { buildPlan, guessMapping };
export { FIELDS } from "./importPlan";

// Firestore จำกัด 500 การเขียนต่อ batch (สเปก: ไม่เกิน 400)
export const BATCH_SIZE = 400;

export const chunkOps = (ops) => {
  const out = [];
  for (let i = 0; i < ops.length; i += BATCH_SIZE) out.push(ops.slice(i, i + BATCH_SIZE));
  return out;
};

// เขียนทีละ batch รายงานความคืบหน้า batch ที่ล้มเก็บไว้ให้กดซ้ำได้
// (ร้านใหม่ได้ id ตั้งแต่ครั้งแรก การเขียนซ้ำจึงไม่สร้างร้านซ้ำ)
export async function runChunks(chunks, uid, onProgress) {
  for (const ops of chunks) {
    for (const op of ops) if (!op.id) op.id = doc(collection(db, "shops")).id;
  }
  const failed = [];
  let ok = 0;
  for (let i = 0; i < chunks.length; i++) {
    try {
      const batch = writeBatch(db);
      for (const op of chunks[i]) {
        const ref = doc(db, "shops", op.id);
        if (op.kind === "create") {
          batch.set(ref, {
            ...op.data,
            apptDate: "",
            lastVisit: null,
            updatedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          // ร้านที่มีอยู่แล้ว: อัปเดตเฉพาะข้อมูลพื้นฐาน ไม่แตะ status/apptDate/lastVisit
          batch.update(ref, { ...op.data, updatedBy: uid, updatedAt: serverTimestamp() });
        }
      }
      await batch.commit();
      ok += chunks[i].length;
    } catch (err) {
      console.error("นำเข้า batch ล้มเหลว", i + 1, err);
      failed.push({ ops: chunks[i], error: err.code || err.message });
    }
    onProgress?.({ done: i + 1, total: chunks.length, ok, failed: failed.length });
  }
  return { ok, failed };
}
