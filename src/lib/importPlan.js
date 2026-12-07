import { STATUSES } from "../lib/statuses";
import { parseCoord } from "../lib/parseCoord";

// ฟังก์ชันล้วน (ไม่แตะ Firebase) ทดสอบแยกได้

export const FIELDS = [
  { key: "code", label: "ລະຫັດຮ້ານ", hint: "ໃຊ້ຈັບຄູ່ເວລານຳເຂົ້າຊ້ຳ" },
  { key: "name", label: "ຊື່ຮ້ານ", required: true },
  { key: "phone", label: "ເບີໂທ" },
  { key: "address", label: "ທີ່ຢູ່/ບ້ານ" },
  { key: "area", label: "ພື້ນທີ່/ເມືອງ" },
  { key: "type", label: "ປະເພດຮ້ານ" },
  { key: "sales", label: "ສາຍຂາຍ" },
  { key: "coord", label: "ພິກັດ (lat,lng ຫຼື ລິ້ງ Google Maps)" },
  { key: "lat", label: "ເສັ້ນຂະໜານ (Latitude)", exact: true },
  { key: "lng", label: "ເສັ້ນແວງ (Longitude)", exact: true },
  { key: "status", label: "ສະຖານະ", hint: "ໃຊ້ສະເພາະຮ້ານໃໝ່" },
];

const ALIASES = {
  code: ["รหัสร้าน", "รหัส", "code", "shopcode", "id", "ລະຫັດ"],
  name: ["ชื่อร้าน", "ชื่อ", "name", "shopname", "shop", "ຊື່ຮ້ານ"],
  phone: ["เบอร์โทร", "เบอร์", "โทร", "tel", "phone", "mobile", "ເບີ"],
  address: ["ที่อยู่", "บ้าน", "address", "ບ້ານ"],
  area: ["พื้นที่", "เมือง", "area", "city", "district", "เขต", "ພື້ນທີ່", "ເມືອງ"],
  type: ["ประเภท", "type", "category", "ປະເພດຮ້ານ"],
  sales: ["สายขาย", "สาย", "sales", "route", "ສາຍຂາຍ"],
  coord: ["พิกัด", "coordinate", "location", "latlng", "ພິກັດ"],
  lat: ["latitude", "lat", "ละติจูด"],
  lng: ["longitude", "lng", "lon", "long", "ลองจิจูด"],
  status: ["สถานะ", "status", "ສະຖານະ"],
};

const norm = (s) => String(s ?? "").toLowerCase().replace(/[\s*_\-./(),:]/g, "");

// เดาการจับคู่คอลัมน์: คอลัมน์ละหนึ่งฟิลด์ ลองตรงเป๊ะก่อน แล้วค่อยแบบมีคำนั้นอยู่
export function guessMapping(headers) {
  const normed = headers.map(norm);
  const used = new Set();
  const map = {};
  for (const f of FIELDS) {
    const al = ALIASES[f.key].map(norm);
    let idx = normed.findIndex((n, i) => !used.has(i) && n && al.includes(n));
    if (idx < 0 && !f.exact) {
      idx = normed.findIndex((n, i) => !used.has(i) && n && al.some((a) => n.includes(a)));
    }
    map[f.key] = idx;
    if (idx >= 0) used.add(idx);
  }
  return map;
}

// ค่าที่ Excel เขียนแบบ ="0205551234" ให้ถอดกลับเป็นข้อความ
const clean = (v) => String(v ?? "").trim().replace(/^="(.*)"$/, "$1").trim();

function matchStatus(label) {
  const t = label.trim();
  if (!t) return { key: "wait", matched: true, given: false };
  const s = STATUSES.find((x) => x.label === t || x.key === t.toLowerCase());
  return s ? { key: s.key, matched: true, given: true } : { key: "wait", matched: false, given: true };
}

const parseNum = (v) => (v === "" ? NaN : Number(String(v).replace(",", ".")));

// rows = แถวข้อมูล (ไม่รวมหัว), existing = ร้านที่มีใน Firestore (ใช้จับคู่ด้วย code)
export function buildPlan(rows, mapping, existing) {
  const get = (row, key) => (mapping[key] >= 0 ? clean(row[mapping[key]]) : "");
  const idByCode = new Map();
  for (const s of existing) if (s.code) idByCode.set(String(s.code).trim(), s.id);

  const ops = [];
  const opByCode = new Map();
  const report = {
    rows: rows.length, blank: 0, skipped: [], badCoords: [], dupInFile: 0,
    statusUnmatched: [], phoneNoZero: 0, create: 0, update: 0,
  };

  rows.forEach((row, i) => {
    const rowNo = i + 2; // แถวที่ 1 คือหัวคอลัมน์
    if (row.every((c) => clean(c) === "")) {
      report.blank += 1;
      return;
    }
    const name = get(row, "name");
    if (!name) {
      report.skipped.push(rowNo);
      return;
    }

    const base = {
      name,
      code: get(row, "code"),
      phone: get(row, "phone"),
      address: get(row, "address"),
      area: get(row, "area"),
      type: get(row, "type"),
      sales: get(row, "sales"),
    };
    if (/^[1-9]\d{8,9}$/.test(base.phone.replace(/[\s-]/g, ""))) report.phoneNoZero += 1;

    // พิกัด: คอลัมน์รวก่อน ไม่มีค่าค่อยใช้ Latitude/Longitude
    let pos = null;
    const rawCoord = get(row, "coord");
    if (rawCoord) {
      pos = parseCoord(rawCoord);
      if (!pos) report.badCoords.push({ row: rowNo, value: rawCoord });
    } else if (mapping.lat >= 0 && mapping.lng >= 0) {
      const la = get(row, "lat");
      const ln = get(row, "lng");
      if (la || ln) {
        const lat = parseNum(la);
        const lng = parseNum(ln);
        if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) pos = { lat, lng };
        else report.badCoords.push({ row: rowNo, value: `${la}, ${ln}` });
      }
    }

    const st = matchStatus(get(row, "status"));
    if (!st.matched) report.statusUnmatched.push({ row: rowNo, value: get(row, "status") });

    const code = base.code;
    const prior = code ? opByCode.get(code) : null;
    const existingId = code ? idByCode.get(code) : null;

    if (prior) {
      // รหัสซ้ำในไฟล์: แถวหลังสุดทับแถวก่อน (เฉพาะช่องที่มีค่า)
      report.dupInFile += 1;
      for (const [k, v] of Object.entries(base)) if (v !== "") prior.data[k] = v;
      if (pos) Object.assign(prior.data, pos);
      if (prior.kind === "create" && st.given) prior.data.status = st.key;
    } else if (existingId) {
      // ร้านที่มีอยู่แล้ว: อัปเดตเฉพาะข้อมูลพื้นฐานที่ไฟล์มีค่า (ช่องว่างไม่ลบของเดิม)
      const data = {};
      for (const [k, v] of Object.entries(base)) if (v !== "") data[k] = v;
      if (pos) Object.assign(data, pos);
      const op = { kind: "update", id: existingId, data };
      ops.push(op);
      opByCode.set(code, op);
    } else {
      const op = {
        kind: "create",
        id: null,
        data: { ...base, lat: pos?.lat ?? null, lng: pos?.lng ?? null, status: st.key },
      };
      ops.push(op);
      if (code) opByCode.set(code, op);
    }
  });

  report.create = ops.filter((o) => o.kind === "create").length;
  report.update = ops.filter((o) => o.kind === "update").length;
  return { ops, report };
}
