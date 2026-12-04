import { arrayUnion, deleteField, doc, updateDoc } from "firebase/firestore";
import { ref, uploadBytesResumable } from "firebase/storage";
import { db, storage } from "../lib/firebase";
import { listPhotos, removePhoto } from "../lib/photoQueue";

// path คงที่ต่อ visit: อัปโหลดซ้ำจะทับไฟล์เดิม ไม่เกิดรูปซ้ำ
export const photoPath = (visitId) => `visits/${visitId}/photo1.jpg`;

export function uploadVisitPhoto(visitId, blob, timeoutMs = 20000) {
  const path = photoPath(visitId);
  const task = uploadBytesResumable(ref(storage, path), blob, { contentType: "image/jpeg" });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      task.cancel();
      reject(new Error("upload-timeout"));
    }, timeoutMs);
    task.on(
      "state_changed",
      null,
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
      () => {
        clearTimeout(timer);
        resolve(path);
      }
    );
  });
}

// ลองอัปโหลดทันที ถ้าไม่ได้ (ออฟไลน์/หมดเวลา/Storage ยังไม่พร้อม) คืน null ให้ผู้เรียกเอาเข้าคิว
export async function tryUploadNow(visitId, blob) {
  if (!navigator.onLine) return null;
  try {
    return await uploadVisitPhoto(visitId, blob);
  } catch (err) {
    console.warn("อัปโหลดรูปไม่สำเร็จ จะเข้าคิวไว้", err.code || err.message);
    return null;
  }
}

let flushing = false;

// ส่งรูปที่ค้างในคิว แล้วผูกเข้ากับ visit (photos + ล้าง photoPending)
export async function flushPhotoQueue() {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of await listPhotos()) {
      try {
        const path = await uploadVisitPhoto(item.visitId, item.blob, 60000);
        await updateDoc(doc(db, "visits", item.visitId), {
          photos: arrayUnion(path),
          photoPending: deleteField(),
        });
        await removePhoto(item.visitId);
        sent += 1;
      } catch (err) {
        console.warn("ส่งรูปจากคิวไม่สำเร็จ จะลองใหม่รอบหน้า", item.visitId, err.code || err.message);
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}
