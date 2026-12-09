// คิวรูปที่ยังอัปโหลดไม่ได้ (ออฟไลน์/เน็ตหลุด) เก็บใน IndexedDB ของเครื่อง
// Firestore คิวเอกสารให้เอง แต่ Firebase Storage ไม่คิวไฟล์ให้ จึงต้องมีคิวนี้
const DB = "kcc-shops-queue";
const STORE = "photos";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore(STORE, { keyPath: "visitId" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req?.result);
    };
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const changed = (r) => {
  window.dispatchEvent(new Event("photoqueue-changed")); // ให้แถบสถานะซิงก์รีเฟรชจำนวนรูปที่รอส่ง
  return r;
};
export const enqueuePhoto = (item) =>
  run("readwrite", (s) => {
    const targetVisitId = item.targetVisitId || item.visitId;
    const queueId = item.queueId || targetVisitId;
    return s.put({
      ...item,
      queueId,
      visitId: queueId,
      targetVisitId,
      queuedAt: Date.now(),
    });
  }).then(changed);

export const removePhoto = (queueId) =>
  run("readwrite", (s) => s.delete(queueId)).then(changed);

export const removePhotosForVisit = (visitId) =>
  run("readwrite", (s) => {
    const request = s.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if ((cursor.value.targetVisitId || cursor.value.visitId) === visitId)
        cursor.delete();
      cursor.continue();
    };
    return request;
  }).then(changed);

export const listPhotos = () => run("readonly", (s) => s.getAll());
