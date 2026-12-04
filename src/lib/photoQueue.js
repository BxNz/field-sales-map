// คิวรูปที่ยังอัปโหลดไม่ได้ (ออฟไลน์/เน็ตหลุด) เก็บใน IndexedDB ของเครื่อง
// Firestore queues documents, but Cloudinary uploads need this local queue while offline.
const DB = "kcc-shops-queue";
const STORE = "photos";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "visitId" });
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

export const enqueuePhoto = (item) => run("readwrite", (s) => s.put({ ...item, queuedAt: Date.now() }));
export const removePhoto = (visitId) => run("readwrite", (s) => s.delete(visitId));
export const listPhotos = () => run("readonly", (s) => s.getAll());
