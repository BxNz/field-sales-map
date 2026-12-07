// ย่อรูปก่อนอัปโหลด: ด้านยาวสุด 1280px, JPEG คุณภาพ 0.8 (ปกติเหลือ ~200–500 KB) และหมุนตาม EXIF
export async function compressImage(file, max = 1280, quality = 0.8) {
  if (!file.type.startsWith("image/")) throw new Error("ໄຟລ໌ທີ່ເລືອກບໍ່ແມ່ນຮູບພາບ");

  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bmp = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("ບໍ່ສາມາດເປີດຮູບໄດ້"));
      };
      img.src = url;
    });
  }

  const w0 = bmp.width;
  const h0 = bmp.height;
  const scale = Math.min(1, max / Math.max(w0, h0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w0 * scale);
  canvas.height = Math.round(h0 * scale);
  canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("ຫຍໍ້ຮູບບໍ່ສຳເລັດ");
  return blob;
}
