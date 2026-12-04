import { useEffect, useState } from "react";
import { Timestamp, collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";

// การเข้าหาของทุกร้านในช่วง `days` วันล่าสุด (นับวันนี้เป็นวันแรก) ใช้คำนวณตัวเลข ▲▼ ของ Funnel
// ใช้ range บนฟิลด์เดียว ไม่ต้องสร้าง index เพิ่ม
export function useRecentVisits(days = 7) {
  const [visits, setVisits] = useState([]);

  useEffect(() => {
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));
    return onSnapshot(
      query(collection(db, "visits"), where("ts", ">=", Timestamp.fromDate(since))),
      (snap) => setVisits(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("โหลด visits ล่าสุดไม่สำเร็จ:", err.code, err.message)
    );
  }, [days]);

  return visits;
}
