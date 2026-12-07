import { round6 } from "./parseCoord";

// ขอตำแหน่งปัจจุบันจากเครื่อง (ต้องเป็น HTTPS หรือ localhost)
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("ອຸປະກອນນີ້ບໍ່ຮອງຮັບການຄົ້ນຫາຕຳແໜ່ງ"));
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
            ? "ບໍ່ໄດ້ອະນຸຍາດໃຫ້ເຂົ້າເຖິງຕຳແໜ່ງ ກະລຸນາເປີດສິດການເຂົ້າເຖິງຕຳແໜ່ງໃນເບຣາວເຊີ ແລ້ວລອງໃໝ່"
            : err.code === 3
            ? "ຄົ້ນຫາຕຳແໜ່ງບໍ່ທັນເວລາ ກະລຸນາລອງໃໝ່ໃນບ່ອນໂລ່ງ"
            : "ຄົ້ນຫາຕຳແໜ່ງບໍ່ສຳເລັດ";
        reject(new Error(msg));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  });
}
