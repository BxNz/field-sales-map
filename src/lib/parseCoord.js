// แปลงข้อความเป็นพิกัด: "17.97, 102.63" หรือลิงก์ Google Maps (@lat,lng / !3d..!4d.. / ?q=lat,lng)
// คืน { lat, lng } หรือ null ถ้าอ่านไม่ได้/อยู่นอกช่วง ±90 / ±180
const N = "(-?\\d+(?:\\.\\d+)?)";
const PATTERNS = [
  new RegExp(`@${N},\\s*${N}`),
  new RegExp(`!3d${N}!4d${N}`),
  new RegExp(`[?&](?:q|ll|query)=${N},\\s*${N}`),
  new RegExp(`^\\s*${N}\\s*[, ]\\s*${N}\\s*$`),
];

export function parseCoord(input) {
  const s = String(input ?? "").trim();
  if (!s) return null;
  for (const re of PATTERNS) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
      return null;
    }
  }
  return null;
}

export const round6 = (n) => Math.round(n * 1e6) / 1e6;
