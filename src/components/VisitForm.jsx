import { useEffect, useState } from "react";
import { STATUSES, needsAppt, nextStatusKey, statusOf } from "../lib/statuses";
import { newVisitId, saveVisit } from "../data/saveVisit";
import { tryUploadNow } from "../data/photos";
import { compressImage } from "../lib/image";
import { enqueuePhoto, removePhoto } from "../lib/photoQueue";
import { getPosition } from "../lib/geo";
import { hasCoords } from "../data/useShops";

const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

// ฟอร์มบันทึกการเข้าหา = ทางเดียวที่เปลี่ยนสถานะร้านได้ (สเปกหัวข้อ 3–4)
export default function VisitForm({ shop, uid, onDone }) {
  const [ts, setTs] = useState(() => toLocalInput(new Date()));
  const [status, setStatus] = useState(shop.status || "wait");
  const [appt, setAppt] = useState(shop.apptDate || "");
  const [name, setName] = useState(shop.name ?? "");
  const [phone, setPhone] = useState(shop.phone ?? "");
  const [address, setAddress] = useState(shop.address ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [coords, setCoords] = useState(null);
  const [setShopPin, setSetShopPin] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsMsg, setGpsMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [photo, setPhoto] = useState(null); // { blob, url }

  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo]);

  async function onPhoto(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    try {
      const blob = await compressImage(f);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      setError(`ใช้รูปนี้ไม่ได้: ${err.message}`);
    }
  }

  const current = statusOf(shop.status);
  const nextKey = nextStatusKey(shop.status || "wait");
  const wantsAppt = needsAppt(status);

  async function useMyLocation() {
    setGpsMsg("");
    setGpsBusy(true);
    try {
      const p = await getPosition();
      setCoords({ lat: p.lat, lng: p.lng });
      setGpsMsg(`บันทึกพิกัดแล้ว (คลาดเคลื่อนประมาณ ${p.accuracy} ม.)`);
    } catch (err) {
      setGpsMsg(err.message);
    } finally {
      setGpsBusy(false);
    }
  }

  function validate() {
    const when = new Date(ts);
    if (!ts || Number.isNaN(when.getTime())) return "เลือกวันเวลาที่เข้าหา";
    if (wantsAppt && !appt) return "สถานะนี้ต้องระบุวันนัด";
    if (!name.trim() || !phone.trim() || !address.trim())
      return "ชื่อร้าน เบอร์ติดต่อ และที่อยู่ ห้ามว่าง ตรวจและแก้ให้ตรงกับร้านจริง";
    if (!confirmed) return "ติ๊กยืนยันว่าตรวจข้อมูลร้านกับร้านจริงแล้ว";
    if (!photo) return "ถ่ายรูปหน้าร้านก่อนบันทึก";
    return "";
  }

  async function onSubmit(e) {
    e.preventDefault();
    const problem = validate();
    setError(problem);
    if (problem) return;
    setBusy(true);
    const visitId = newVisitId();
    try {
      // Queue only offline/transient Cloudinary failures; configuration and HTTP errors are shown.
      setStage("กำลังอัปโหลดรูป…");
      const path = await tryUploadNow(visitId, photo.blob);
      if (!path) await enqueuePhoto({ visitId, shopId: shop.id, blob: photo.blob });
      setStage("กำลังบันทึก…");
      const result = await saveVisit({
        shop,
        uid,
        ts: new Date(ts),
        status,
        apptDate: wantsAppt ? appt : "", // วันนัดมีค่าเฉพาะสถานะนัด (collected ล้างวันนัด)
        note: note.trim(),
        verified: { name: name.trim(), phone: phone.trim(), address: address.trim() },
        coords,
        setShopPin,
        visitId,
        photos: path ? [path] : [],
        photoPending: !path,
      });
      onDone(result);
    } catch (err) {
      console.error(err);
      removePhoto(visitId).catch(() => {}); // บันทึกไม่สำเร็จ ไม่ปล่อยรูปค้างในคิว
      setError(
        err.code === "permission-denied"
          ? "ไม่มีสิทธิ์บันทึก ตรวจ Security Rules และสถานะบัญชี"
          : err.message?.startsWith("Cloudinary")
            ? `อัปโหลดรูปไม่สำเร็จ: ${err.message}`
            : `บันทึกไม่สำเร็จ: ${err.code || err.message}`
      );
      setBusy(false);
      setStage("");
    }
  }

  return (
    <form className="form form--visit" onSubmit={onSubmit} noValidate>
      <div className="form__fields">
        <p className="form__shop">
          <strong>{shop.name}</strong>
          <span className="chip" style={{ background: current.color }}>{current.label}</span>
        </p>

        <label>
          <span className="req">วันเวลาที่เข้าหา</span>
          <input className="field" type="datetime-local" value={ts} onChange={(e) => setTs(e.target.value)} />
        </label>

        <label>
          <span className="req">สถานะหลังเข้าหา</span>
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
        {nextKey && nextKey !== status && (
          <button type="button" className="btn btn--ghost" onClick={() => setStatus(nextKey)}>
            ย้ายไปขั้นถัดไป: {statusOf(nextKey).label}
          </button>
        )}

        {wantsAppt && (
          <label>
            <span className="req">วันนัด</span>
            <input className="field" type="date" value={appt} onChange={(e) => setAppt(e.target.value)} />
          </label>
        )}

        <fieldset className="form__verify">
          <legend>ตรวจข้อมูลร้านให้ตรงกับร้านจริง</legend>
          <label>
            <span className="req">ชื่อร้าน</span>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span className="req">เบอร์ติดต่อ</span>
            <input className="field" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            <span className="req">ที่อยู่</span>
            <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            ฉันตรวจข้อมูลข้างต้นกับร้านจริงแล้ว
          </label>
        </fieldset>

        <fieldset className="form__photo">
          <legend><span className="req">รูปหน้าร้าน</span></legend>
          {photo ? (
            <img className="photo-prev" src={photo.url} alt="ตัวอย่างรูปหน้าร้าน" />
          ) : (
            <p className="muted form__hint">ยังไม่ได้ถ่ายรูป</p>
          )}
          <div className="form__row">
            <label className="btn btn--ghost wizard__file">
              {photo ? "ถ่ายใหม่" : "ถ่ายรูป"}
              <input type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
            </label>
            <label className="btn btn--ghost wizard__file">
              เลือกจากเครื่อง
              <input type="file" accept="image/*" hidden onChange={onPhoto} />
            </label>
          </div>
        </fieldset>

        <label>
          โน้ต
          <textarea className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        <div className="form__gps">
          <button type="button" className="btn btn--ghost" onClick={useMyLocation} disabled={gpsBusy}>
            {gpsBusy ? "กำลังหาตำแหน่ง…" : coords ? "หาตำแหน่งใหม่" : "บันทึกพิกัดตอนเข้าหา (ไม่บังคับ)"}
          </button>
          {gpsMsg && <p className="muted form__hint" role="status">{gpsMsg}</p>}
          {coords && !hasCoords(shop) && (
            <label className="check">
              <input type="checkbox" checked={setShopPin} onChange={(e) => setSetShopPin(e.target.checked)} />
              ใช้พิกัดนี้เป็นพิกัดของร้านด้วย (ร้านนี้ยังไม่มีพิกัด)
            </label>
          )}
        </div>
      </div>

      <div className="form__footer">
        {error && <p className="alert alert--error" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? stage || "กำลังบันทึก…" : "บันทึกการเข้าหา"}
        </button>
      </div>
    </form>
  );
}
