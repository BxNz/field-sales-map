import { useEffect, useState } from "react";
import { useOnline } from "../hooks/useOnline";
import { listPhotos } from "../lib/photoQueue";

function usePendingPhotos() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const refresh = () => listPhotos().then((l) => setCount(l.length)).catch(() => {});
    refresh();
    window.addEventListener("photoqueue-changed", refresh);
    window.addEventListener("online", refresh);
    const timer = setInterval(refresh, 15000);
    return () => {
      window.removeEventListener("photoqueue-changed", refresh);
      window.removeEventListener("online", refresh);
      clearInterval(timer);
    };
  }, []);
  return count;
}

// แถบสถานะซิงก์: โผล่เฉพาะตอนออฟไลน์ หรือมีของรอส่ง (Firestore ส่งเองเมื่อออนไลน์)
export default function SyncStatus({ pendingShops = 0 }) {
  const online = useOnline();
  const photos = usePendingPhotos();
  if (online && pendingShops === 0 && photos === 0) return null;

  const parts = [];
  if (pendingShops > 0) parts.push(`ຮ້ານລໍຖ້າຊິງຄ໌ ${pendingShops}`);
  if (photos > 0) parts.push(`ຮູບລໍຖ້າສົ່ງ ${photos}`);

  return (
    <div className={`syncbar ${online ? "syncbar--sync" : "syncbar--off"}`} role="status" aria-live="polite">
      {online ? "ກຳລັງຊິງຄ໌" : "ອອຟໄລນ໌ — ຍັງໃຊ້ງານຕໍ່ໄດ້ ຂໍ້ມູນຈະຊິງຄ໌ເມື່ອມີສັນຍານ"}
      {parts.length > 0 && ` · ${parts.join(" · ")}`}
    </div>
  );
}
