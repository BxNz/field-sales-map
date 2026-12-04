// สร้าง CSV (UTF-8 + BOM ให้ Excel อ่านภาษาไทย/ลาวได้) และดาวน์โหลดจากเบราว์เซอร์
// ค่าในเซลล์:
//   - ข้อความ/ตัวเลขธรรมดา  -> เขียนตามนั้น (ขึ้นต้นด้วย = + - @ จะใส่ ' นำหน้า กัน formula injection)
//   - { text: "0205551234" } -> เขียนเป็น ="0205551234" เพื่อให้ Excel ไม่ตัดเลข 0 นำหน้า
const quote = (s) => `"${s.replace(/"/g, '""')}"`;

function cell(v) {
  if (v == null || v === "") return "";
  if (typeof v === "object" && "text" in v) return v.text ? quote(`="${String(v.text).replace(/"/g, '""')}"`) : "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? quote(s) : s;
}

export function toCsv(rows) {
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function downloadCsv(filename, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const stamp = () => new Date().toLocaleDateString("sv-SE").replace(/-/g, "");
