import {
  Timestamp,
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { settle } from "./offline";
import { INTEREST_TYPES } from "../lib/statuses";

// บันทึกการเข้าหา: สร้าง visit + อัปเดตร้าน ใน batched write เดียว (สเปกหัวข้อ 6)
// ไม่ให้เหลือแค่อย่างใดอย่างหนึ่ง
// สร้าง id ล่วงหน้า เพื่อใช้ตั้งชื่อไฟล์รูปก่อนเขียนเอกสาร
export const newVisitId = () => doc(collection(db, "visits")).id;

export function saveVisit({
  shop,
  uid,
  ts,
  status,
  interestType,
  interestCondition,
  note,
  verified,
  coords,
  setShopPin,
  visitId,
  photos = [],
  pendingPhotoIds = [],
}) {
  const visitRef = doc(db, "visits", visitId ?? newVisitId());
  const shopRef = doc(db, "shops", shop.id);
  const from = shop.status || "wait";
  const savedInterestType =
    status === "interested" && INTEREST_TYPES.some((type) => type.key === interestType)
      ? interestType
      : "";
  const savedInterestCondition =
    savedInterestType === "conditions" ? String(interestCondition ?? "").trim() : "";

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
    from,
    to: status,
    ...(savedInterestType ? { interestType: savedInterestType } : {}),
    ...(savedInterestCondition ? { interestCondition: savedInterestCondition } : {}),
    note,
    photos, // Cloudinary IDs are prefixed; legacy Firebase Storage paths remain supported.
    ...(pendingPhotoIds.length
      ? {
          photoPending: true,
          photoPendingCount: pendingPhotoIds.length,
          pendingPhotoIds,
        }
      : {}),
    ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
    verified: { ...verified, changed },
    createdAt: serverTimestamp(),
  });
  batch.update(shopRef, {
    status,
    interestType: savedInterestType,
    interestCondition: savedInterestCondition,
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
