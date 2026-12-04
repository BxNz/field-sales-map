import { useMemo, useState } from "react";
import { FIELDS, buildPlan, chunkOps, guessMapping, runChunks } from "../lib/importShops";
import { downloadImportTemplate } from "../lib/exportCsv";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 5000;

// ขั้นตอน: เลือกไฟล์ -> จับคู่คอลัมน์ -> ตรวจก่อนนำเข้า -> นำเข้า (Admin เท่านั้น)
export default function ImportWizard({ shops, uid, onClose }) {
  const [step, setStep] = useState("pick");
  const [file, setFile] = useState(null);
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [failedChunks, setFailedChunks] = useState([]);

  const plan = useMemo(
    () => (step === "preview" || step === "run" ? buildPlan(rows, mapping, shops) : null),
    [step, rows, mapping, shops]
  );

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setError("");
    if (f.size > MAX_BYTES) {
      setError("ไฟล์ใหญ่เกิน 10 MB");
      return;
    }
    setBusy(true);
    try {
      const XLSX = await import("xlsx"); // โหลดเมื่อใช้งานเท่านั้น ไม่ทำให้หน้าแรกหนักขึ้น
      let wb;
      if (/\.csv$/i.test(f.name)) {
        const text = (await f.text()).replace(/^\uFEFF/, "");
        wb = XLSX.read(text, { type: "string", raw: true }); // raw: เก็บเป็นข้อความ เลข 0 นำหน้าไม่หาย
      } else {
        wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      }
      const ws = wb.Sheets[wb.SheetNames[0]];
      if (!ws) throw new Error("ไม่พบชีตในไฟล์");
      // raw:false = อ่านค่าตามที่แสดงใน Excel (เป็นข้อความ) ไม่แปลงเบอร์เป็นตัวเลข
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
      if (aoa.length < 2) throw new Error("ไฟล์ไม่มีข้อมูล (ต้องมีหัวคอลัมน์และอย่างน้อย 1 แถว)");
      if (aoa.length - 1 > MAX_ROWS) throw new Error(`ไฟล์มีเกิน ${MAX_ROWS} แถว`);
      const hs = aoa[0].map((h, i) => String(h ?? "").trim() || `(คอลัมน์ ${i + 1})`);
      setFile(f);
      setHeaders(hs);
      setRows(aoa.slice(1));
      setMapping(guessMapping(hs));
      setStep("map");
    } catch (err) {
      console.error(err);
      setError(`อ่านไฟล์ไม่สำเร็จ: ${err.message}`);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function start(chunks) {
    if (!navigator.onLine) {
      setError("ต้องออนไลน์ก่อนนำเข้า");
      return;
    }
    setError("");
    setStep("run");
    setBusy(true);
    setProgress({ done: 0, total: chunks.length, ok: 0, failed: 0 });
    const res = await runChunks(chunks, uid, setProgress);
    setFailedChunks(res.failed);
    setResult((prev) => ({ ok: (prev?.ok ?? 0) + res.ok, failed: res.failed.reduce((n, f) => n + f.ops.length, 0) }));
    setBusy(false);
  }

  const sample = (key) => {
    const i = mapping[key];
    return i >= 0 ? String(rows[0]?.[i] ?? "") : "";
  };
  const set = (key, v) => setMapping((m) => ({ ...m, [key]: Number(v) }));
  const canPreview = mapping.name >= 0;
  const r = plan?.report;

  return (
    <div className="wizard">
      {error && <p className="alert alert--error" role="alert">{error}</p>}

      {step === "pick" && (
        <div className="form">
          <p className="muted">
            เลือกไฟล์ .xlsx / .xls / .csv ระบบอ่านชีตแรก และใช้แถวแรกเป็นหัวคอลัมน์
          </p>
          <label className="btn wizard__file">
            {busy ? "กำลังอ่านไฟล์…" : "เลือกไฟล์"}
            <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} disabled={busy} hidden />
          </label>
          <button type="button" className="link" onClick={downloadImportTemplate}>
            ดาวน์โหลดไฟล์แม่แบบ (.csv)
          </button>
          <ul className="wizard__rules">
            <li>บังคับเฉพาะ “ชื่อร้าน” แถวที่ชื่อว่างจะถูกข้าม</li>
            <li>นำเข้าซ้ำ: ร้านที่ “รหัสร้าน” ตรงกัน จะอัปเดตเฉพาะข้อมูลพื้นฐาน ไม่แตะสถานะ วันนัด และประวัติ</li>
            <li>ช่องที่ว่างในไฟล์ จะไม่ลบข้อมูลเดิมของร้านที่มีอยู่</li>
          </ul>
        </div>
      )}

      {step === "map" && (
        <div className="form">
          <p className="muted">
            ไฟล์ <strong>{file?.name}</strong> · {rows.length} แถว · เลือกว่าคอลัมน์ไหนคือข้อมูลอะไร
          </p>
          {FIELDS.map((f) => (
            <label key={f.key} className="wizard__map">
              <span className={f.required ? "req" : ""}>
                {f.label}
                {f.hint && <small> ({f.hint})</small>}
              </span>
              <select className="field" value={mapping[f.key] ?? -1} onChange={(e) => set(f.key, e.target.value)}>
                <option value={-1}>— ไม่นำเข้า —</option>
                {headers.map((h, i) => (
                  <option key={i} value={i}>{h}</option>
                ))}
              </select>
              {sample(f.key) && <small className="wizard__sample">ตัวอย่าง: {sample(f.key)}</small>}
            </label>
          ))}
          {!canPreview && <p className="alert alert--warn">ต้องเลือกคอลัมน์ “ชื่อร้าน”</p>}
          <div className="form__row">
            <button type="button" className="btn btn--ghost" onClick={() => setStep("pick")}>ย้อนกลับ</button>
            <button type="button" className="btn" disabled={!canPreview} onClick={() => setStep("preview")}>
              ตรวจก่อนนำเข้า
            </button>
          </div>
        </div>
      )}

      {step === "preview" && r && (
        <div className="form">
          <dl className="kv wizard__sum">
            <dt>จะเพิ่มร้านใหม่</dt><dd><strong>{r.create}</strong></dd>
            <dt>จะอัปเดต (รหัสตรงกัน)</dt><dd><strong>{r.update}</strong></dd>
            <dt>ข้าม (ชื่อว่าง)</dt><dd className={r.skipped.length ? "is-due" : ""}>{r.skipped.length}</dd>
            <dt>พิกัดผิดรูปแบบ</dt><dd className={r.badCoords.length ? "is-due" : ""}>{r.badCoords.length}</dd>
            <dt>สถานะไม่ตรง → รอติดต่อ</dt><dd>{r.statusUnmatched.length}</dd>
            <dt>รหัสซ้ำในไฟล์</dt><dd>{r.dupInFile}</dd>
            <dt>แถวว่าง</dt><dd>{r.blank}</dd>
          </dl>

          {r.skipped.length > 0 && (
            <p className="alert alert--warn">แถวที่ถูกข้าม (ชื่อว่าง): {r.skipped.slice(0, 20).join(", ")}{r.skipped.length > 20 && " …"}</p>
          )}
          {r.badCoords.length > 0 && (
            <div className="alert alert--warn">
              พิกัดอ่านไม่ได้ (ร้านจะถูกนำเข้าโดยไม่มีพิกัด):
              <ul>
                {r.badCoords.slice(0, 8).map((b) => (
                  <li key={b.row}>แถว {b.row}: {b.value}</li>
                ))}
              </ul>
              {r.badCoords.length > 8 && `…และอีก ${r.badCoords.length - 8} แถว`}
            </div>
          )}
          {r.phoneNoZero > 0 && (
            <p className="alert alert--warn">
              มี {r.phoneNoZero} เบอร์ที่ขึ้นต้นไม่ใช่ 0 (อาจเป็นเพราะ Excel ตัดเลข 0 นำหน้า) ตรวจไฟล์ต้นทาง ตั้งคอลัมน์เป็นชนิดข้อความแล้วนำเข้าใหม่ได้
            </p>
          )}

          <div className="form__row">
            <button type="button" className="btn btn--ghost" onClick={() => setStep("map")}>ย้อนกลับ</button>
            <button
              type="button"
              className="btn"
              disabled={plan.ops.length === 0}
              onClick={() => start(chunkOps(plan.ops))}
            >
              นำเข้า {plan.ops.length} ร้าน
            </button>
          </div>
        </div>
      )}

      {step === "run" && (
        <div className="form">
          {progress && (
            <>
              <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                <span style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
              <p className="muted">
                {busy ? "กำลังนำเข้า…" : "เสร็จสิ้น"} batch {progress.done}/{progress.total} · สำเร็จ {result?.ok ?? progress.ok} ร้าน
              </p>
            </>
          )}
          {!busy && result && result.failed === 0 && (
            <p className="alert alert--ok">นำเข้าสำเร็จ {result.ok} ร้าน</p>
          )}
          {!busy && result && result.failed > 0 && (
            <>
              <p className="alert alert--error" role="alert">
                ล้มเหลว {result.failed} ร้าน ({failedChunks.map((f) => f.error).join(", ")}) ร้านที่สำเร็จแล้วไม่ถูกเขียนซ้ำ
              </p>
              <button type="button" className="btn" onClick={() => start(failedChunks.map((f) => f.ops))}>
                นำเข้าเฉพาะส่วนที่ล้มซ้ำ
              </button>
            </>
          )}
          {!busy && <button type="button" className="btn btn--ghost" onClick={onClose}>ปิด</button>}
        </div>
      )}
    </div>
  );
}
