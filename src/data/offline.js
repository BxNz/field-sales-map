// เขียน Firestore แบบรองรับออฟไลน์: ถ้าไม่ตอบกลับใน ms มิลลิวินาที ถือว่าคิวไว้ในเครื่อง
// (Firestore เก็บคำสั่งเขียนไว้ใน cache แล้วส่งให้เองเมื่อออนไลน์) คืน "synced" | "queued"
// ถ้าเซิร์ฟเวอร์ปฏิเสธก่อนหมดเวลา (เช่น permission-denied) จะ throw
export async function settle(promise, ms = 4000) {
  let timer;
  const queued = new Promise((resolve) => {
    timer = setTimeout(() => resolve("queued"), ms);
  });
  try {
    return await Promise.race([promise.then(() => "synced"), queued]);
  } finally {
    clearTimeout(timer);
  }
}
