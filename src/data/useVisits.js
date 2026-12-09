import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";

// ประวัติการเข้าหาของร้านเดียว (ไม่ใช้ orderBy เพื่อไม่ต้องสร้าง index เรียงฝั่ง client แทน)
export function useVisits(shopId) {
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!shopId) return;
    setLoading(true);
    setVisits([]);
    setError(null);
    return onSnapshot(
      query(collection(db, "visits"), where("shopId", "==", shopId)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => (b.ts?.toMillis?.() ?? 0) - (a.ts?.toMillis?.() ?? 0));
        setVisits(rows);
        setError(null);
        setLoading(false);
      },
      (err) => {
        console.error("โหลด visits ไม่สำเร็จ:", err.code, err.message);
        setError(err);
        setLoading(false);
      }
    );
  }, [shopId]);

  return { visits, loading, error };
}
