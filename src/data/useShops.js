import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";

// โหลดร้านทั้งหมดครั้งเดียวแล้ว subscribe แบบเรียลไทม์ (สเปกหัวข้อ 6: ~500 documents)
export function useShops(enabled = true) {
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      collection(db, "shops"),
      { includeMetadataChanges: true },
      (snap) => {
        // รอคำตอบจากเซิร์ฟเวอร์ ถ้าแคชในเครื่องยังว่าง
        if (snap.empty && snap.metadata.fromCache) return;
        setShops(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setError(null);
        setLoading(false);
      },
      (err) => {
        console.error("โหลด shops ไม่สำเร็จ:", err.code, err.message);
        setError(err);
        setLoading(false);
      }
    );
  }, [enabled]);

  return { shops, loading, error };
}

export const hasCoords = (s) =>
  typeof s.lat === "number" &&
  typeof s.lng === "number" &&
  Math.abs(s.lat) <= 90 &&
  Math.abs(s.lng) <= 180;
