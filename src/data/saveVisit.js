import {
  Timestamp, collection, doc, serverTimestamp, writeBatch,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { settle } from "./offline";

// บันทึกการเข้าหา: สร้าง visit + อัปเดตร้าน ใน batched write เดียว (สเปกหัวข้อ 6)
// ไม่ให้เหลือแค่อย่างใดอย่างหนึ่ง
export function saveVisit({ shop, uid, ts, status, apptDate, note, verified, coords, setShopPin }) {
  const visitRef = doc(collection(db, "visits"));
  const shopRef = doc(db, "shops", shop.id);

  const changed =
    verified.name !== (shop.name ?? "") ||
    verified.phone !== (shop.phone ?? "") ||
    verified.address !== (shop.address ?? "");

  const tsStamp = Timestamp.fromDate(ts);
  // "เข้าหาล่าสุด" นับจากวันเวลาที่ผู้ใช้เลือก แต่กรอกย้อนหลังต้องไม่ทำให้ค่าเก่าลง
  const prevMs = shop.lastVisit?.toMillis?.() ?? 0;
  const lastVisit = ts.getTime() >= prevMs ? tsStamp : shop.lastVisit;

  const batch = writeBatch(db);
  batch.set(visitRef, {
    shopId: shop.id,
    shopName: verified.name,
    ts: tsStamp,
    by: uid,
    from: shop.status || "wait",
    to: status,
    apptDate,
    note,
    photos: [], // รูปหน้าร้านเพิ่มในช่วง 3 (ต้องเปิด Firebase Storage)
    ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
    verified: { ...verified, changed },
    createdAt: serverTimestamp(),
  });
  batch.update(shopRef, {
    status,
    apptDate,
    lastVisit,
    name: verified.name,
    phone: verified.phone,
    address: verified.address,
    verifiedAt: serverTimestamp(),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
    ...(setShopPin && coords ? { lat: coords.lat, lng: coords.lng } : {}),
  });
  return settle(batch.commit());
}
