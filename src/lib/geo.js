import { round6 } from "./parseCoord";

// ขอตำแหน่งปัจจุบันจากเครื่อง (ต้องเป็น HTTPS หรือ localhost)
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("เครื่องนี้ไม่รองรับการหาตำแหน่ง"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: round6(p.coords.latitude),
          lng: round6(p.coords.longitude),
          accuracy: Math.round(p.coords.accuracy),
        }),
      (err) => {
        const msg =
          err.code === 1
            ? "ไม่ได้อนุญาตให้เข้าถึงตำแหน่ง เปิดสิทธิ์ตำแหน่งของเบราว์เซอร์แล้วลองใหม่"
            : err.code === 3
            ? "หาตำแหน่งไม่ทันเวลา ลองใหม่ในที่โล่ง"
            : "หาตำแหน่งไม่สำเร็จ";
        reject(new Error(msg));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  });
}
