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
      setError("ໄຟລ໌ໃຫຍ່ເກີນ 10 MB");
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
      if (!ws) throw new Error("ບໍ່ພົບຊີດໃນໄຟລ໌");
      // raw:false = อ่านค่าตามที่แสดงใน Excel (เป็นข้อความ) ไม่แปลงเบอร์เป็นตัวเลข
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
      if (aoa.length < 2) throw new Error("ໄຟລ໌ບໍ່ມີຂໍ້ມູນ (ຕ້ອງມີຫົວຄໍລຳ ແລະ ຢ່າງໜ້ອຍ 1 ແຖວ)");
      if (aoa.length - 1 > MAX_ROWS) throw new Error(`ໄຟລ໌ມີເກີນ ${MAX_ROWS} ແຖວ`);
      const hs = aoa[0].map((h, i) => String(h ?? "").trim() || `(ຄໍລຳ ${i + 1})`);
      setFile(f);
      setHeaders(hs);
      setRows(aoa.slice(1));
      setMapping(guessMapping(hs));
      setStep("map");
    } catch (err) {
      console.error(err);
      setError(`ອ່ານໄຟລ໌ບໍ່ສຳເລັດ: ${err.message}`);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function start(chunks) {
    if (!navigator.onLine) {
      setError("ຕ້ອງອອນລາຍກ່ອນນຳເຂົ້າ");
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
            ເລືອກໄຟລ໌ .xlsx / .xls / .csv ລະບົບຈະອ່ານຊີດທຳອິດ ແລະ ໃຊ້ແຖວທຳອິດເປັນຫົວຄໍລຳ
          </p>
          <label className="btn wizard__file">
            {busy ? "ກຳລັງອ່ານໄຟລ໌…" : "ເລືອກໄຟລ໌"}
            <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} disabled={busy} hidden />
          </label>
          <button type="button" className="link" onClick={downloadImportTemplate}>
            ດາວໂຫຼດໄຟລ໌ແມ່ແບບ (.csv)
          </button>
          <ul className="wizard__rules">
            <li>ບັງຄັບສະເພາະ “ຊື່ຮ້ານ” ແຖວທີ່ບໍ່ມີຊື່ຈະຖືກຂ້າມ</li>
            <li>ນຳເຂົ້າຊ້ຳ: ຮ້ານທີ່ “ລະຫັດຮ້ານ” ກົງກັນ ຈະອັບເດດສະເພາະຂໍ້ມູນພື້ນຖານ ບໍ່ປ່ຽນສະຖານະ, ວັນນັດ ແລະ ປະຫວັດ</li>
            <li>ຊ່ອງວ່າງໃນໄຟລ໌ຈະບໍ່ລຶບຂໍ້ມູນເກົ່າຂອງຮ້ານ</li>
          </ul>
        </div>
      )}

      {step === "map" && (
        <div className="form">
          <p className="muted">
            ໄຟລ໌ <strong>{file?.name}</strong> · {rows.length} ແຖວ · ເລືອກວ່າແຕ່ລະຄໍລຳແມ່ນຂໍ້ມູນຫຍັງ
          </p>
          {FIELDS.map((f) => (
            <label key={f.key} className="wizard__map">
              <span className={f.required ? "req" : ""}>
                {f.label}
                {f.hint && <small> ({f.hint})</small>}
              </span>
              <select className="field" value={mapping[f.key] ?? -1} onChange={(e) => set(f.key, e.target.value)}>
                <option value={-1}>— ບໍ່ນຳເຂົ້າ —</option>
                {headers.map((h, i) => (
                  <option key={i} value={i}>{h}</option>
                ))}
              </select>
              {sample(f.key) && <small className="wizard__sample">ຕົວຢ່າງ: {sample(f.key)}</small>}
            </label>
          ))}
          {!canPreview && <p className="alert alert--warn">ຕ້ອງເລືອກຄໍລຳ “ຊື່ຮ້ານ”</p>}
          <div className="form__row">
            <button type="button" className="btn btn--ghost" onClick={() => setStep("pick")}>ກັບຄືນ</button>
            <button type="button" className="btn" disabled={!canPreview} onClick={() => setStep("preview")}>
              ກວດສອບກ່ອນນຳເຂົ້າ
            </button>
          </div>
        </div>
      )}

      {step === "preview" && r && (
        <div className="form">
          <dl className="kv wizard__sum">
            <dt>ຈະເພີ່ມຮ້ານໃໝ່</dt><dd><strong>{r.create}</strong></dd>
            <dt>ຈະອັບເດດ (ລະຫັດກົງກັນ)</dt><dd><strong>{r.update}</strong></dd>
            <dt>ຂ້າມ (ບໍ່ມີຊື່)</dt><dd className={r.skipped.length ? "is-due" : ""}>{r.skipped.length}</dd>
            <dt>ຮູບແບບພິກັດບໍ່ຖືກຕ້ອງ</dt><dd className={r.badCoords.length ? "is-due" : ""}>{r.badCoords.length}</dd>
            <dt>ສະຖານະບໍ່ກົງ → ລໍຖ້າຕິດຕໍ່</dt><dd>{r.statusUnmatched.length}</dd>
            <dt>ລະຫັດຊ້ຳໃນໄຟລ໌</dt><dd>{r.dupInFile}</dd>
            <dt>ແຖວວ່າງ</dt><dd>{r.blank}</dd>
          </dl>

          {r.skipped.length > 0 && (
            <p className="alert alert--warn">ແຖວທີ່ຖືກຂ້າມ (ບໍ່ມີຊື່): {r.skipped.slice(0, 20).join(", ")}{r.skipped.length > 20 && " …"}</p>
          )}
          {r.badCoords.length > 0 && (
            <div className="alert alert--warn">
              ອ່ານພິກັດບໍ່ໄດ້ (ຮ້ານຈະຖືກນຳເຂົ້າໂດຍບໍ່ມີພິກັດ):
              <ul>
                {r.badCoords.slice(0, 8).map((b) => (
                  <li key={b.row}>ແຖວ {b.row}: {b.value}</li>
                ))}
              </ul>
              {r.badCoords.length > 8 && `…ແລະອີກ ${r.badCoords.length - 8} ແຖວ`}
            </div>
          )}
          {r.phoneNoZero > 0 && (
            <p className="alert alert--warn">
              ມີ {r.phoneNoZero} ເບີທີ່ບໍ່ໄດ້ຂຶ້ນຕົ້ນດ້ວຍ 0 (ອາດເປັນເພາະ Excel ຕັດເລກ 0 ນຳໜ້າ) ກວດໄຟລ໌ຕົ້ນສະບັບ ຕັ້ງຄໍລຳເປັນຂໍ້ຄວາມ ແລ້ວນຳເຂົ້າໃໝ່
            </p>
          )}

          <div className="form__row">
            <button type="button" className="btn btn--ghost" onClick={() => setStep("map")}>ກັບຄືນ</button>
            <button
              type="button"
              className="btn"
              disabled={plan.ops.length === 0}
              onClick={() => start(chunkOps(plan.ops))}
            >
              ນຳເຂົ້າ {plan.ops.length} ຮ້ານ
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
                {busy ? "ກຳລັງນຳເຂົ້າ…" : "ສຳເລັດ"} batch {progress.done}/{progress.total} · ສຳເລັດ {result?.ok ?? progress.ok} ຮ້ານ
              </p>
            </>
          )}
          {!busy && result && result.failed === 0 && (
            <p className="alert alert--ok">ນຳເຂົ້າສຳເລັດ {result.ok} ຮ້ານ</p>
          )}
          {!busy && result && result.failed > 0 && (
            <>
              <p className="alert alert--error" role="alert">
                ລົ້ມເຫຼວ {result.failed} ຮ້ານ ({failedChunks.map((f) => f.error).join(", ")}) ຮ້ານທີ່ສຳເລັດແລ້ວຈະບໍ່ຖືກຂຽນຊ້ຳ
              </p>
              <button type="button" className="btn" onClick={() => start(failedChunks.map((f) => f.ops))}>
                ນຳເຂົ້າສະເພາະສ່ວນທີ່ລົ້ມເຫຼວອີກຄັ້ງ
              </button>
            </>
          )}
          {!busy && <button type="button" className="btn btn--ghost" onClick={onClose}>ປິດ</button>}
        </div>
      )}
    </div>
  );
}
