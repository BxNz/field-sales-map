import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";

// uid -> ชื่อ สำหรับแสดงผู้บันทึกในประวัติ (ผู้ใช้มีแค่ไม่กี่คน)
export function useUsers(enabled = true) {
  const [names, setNames] = useState({});
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      collection(db, "users"),
      (snap) => setNames(Object.fromEntries(snap.docs.map((d) => [d.id, d.data().name || ""]))),
      (err) => console.error("โหลด users ไม่สำเร็จ:", err.code)
    );
  }, [enabled]);
  return names;
}
