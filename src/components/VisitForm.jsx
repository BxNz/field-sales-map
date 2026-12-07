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
      setError(`ໃຊ້ຮູບນີ້ບໍ່ໄດ້: ${err.message}`);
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
      setGpsMsg(`ບັນທຶກພິກັດແລ້ວ (ຄາດເຄື່ອນປະມານ ${p.accuracy} ແມັດ)`);
    } catch (err) {
      setGpsMsg(err.message);
    } finally {
      setGpsBusy(false);
    }
  }

  function validate() {
    const when = new Date(ts);
    if (!ts || Number.isNaN(when.getTime())) return "ກະລຸນາເລືອກວັນ ແລະ ເວລາເຂົ້າພົບ";
    if (wantsAppt && !appt) return "ສະຖານະນີ້ຕ້ອງລະບຸວັນນັດ";
    if (!name.trim() || !phone.trim() || !address.trim())
      return "ຊື່ຮ້ານ, ເບີໂທ ແລະ ທີ່ຢູ່ຫ້າມວ່າງ ກະລຸນາກວດ ແລະ ແກ້ໃຫ້ຖືກຕ້ອງ";
    if (!confirmed) return "ກະລຸນາໝາຍຢືນຢັນວ່າໄດ້ກວດຂໍ້ມູນກັບຮ້ານຈິງແລ້ວ";
    if (!photo) return "ກະລຸນາຖ່າຍຮູບໜ້າຮ້ານກ່ອນບັນທຶກ";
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
      setStage("ກຳລັງອັບໂຫຼດຮູບ…");
      const path = await tryUploadNow(visitId, photo.blob);
      if (!path) await enqueuePhoto({ visitId, shopId: shop.id, blob: photo.blob });
      setStage("ກຳລັງບັນທຶກ…");
      const result = await saveVisit({
        shop,
        uid,
        ts: new Date(ts),
        status,
        apptDate: wantsAppt ? appt : "", // ວັນນັດມີຄ່າສະເພາະສະຖານະນັດ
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
          ? "ບໍ່ມີສິດບັນທຶກ ກະລຸນາກວດກົດຄວາມປອດໄພ ແລະ ສະຖານະບັນຊີ"
          : err.message?.startsWith("Cloudinary")
            ? `ອັບໂຫຼດຮູບບໍ່ສຳເລັດ: ${err.message}`
            : `ບັນທຶກບໍ່ສຳເລັດ: ${err.code || err.message}`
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
          <span className="req">ວັນເວລາເຂົ້າພົບ</span>
          <input className="field" type="datetime-local" value={ts} onChange={(e) => setTs(e.target.value)} />
        </label>

        <label>
          <span className="req">ສະຖານະຫຼັງເຂົ້າພົບ</span>
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
        {nextKey && nextKey !== status && (
          <button type="button" className="btn btn--ghost" onClick={() => setStatus(nextKey)}>
            ໄປຂັ້ນຕໍ່ໄປ: {statusOf(nextKey).label}
          </button>
        )}

        {wantsAppt && (
          <label>
            <span className="req">ວັນນັດ</span>
            <input className="field" type="date" value={appt} onChange={(e) => setAppt(e.target.value)} />
          </label>
        )}

        <fieldset className="form__verify">
          <legend>ກວດສອບຂໍ້ມູນຮ້ານໃຫ້ຖືກຕ້ອງກັບຮ້ານຈິງ</legend>
          <label>
            <span className="req">ຊື່ຮ້ານ</span>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span className="req">ເບີໂທຕິດຕໍ່</span>
            <input className="field" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            <span className="req">ທີ່ຢູ່</span>
            <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            ຂ້ອຍໄດ້ກວດສອບຂໍ້ມູນຂ້າງເທິງກັບຮ້ານຈິງແລ້ວ
          </label>
        </fieldset>

        <fieldset className="form__photo">
          <legend><span className="req">ຮູບໜ້າຮ້ານ</span></legend>
          {photo ? (
            <img className="photo-prev" src={photo.url} alt="ຕົວຢ່າງຮູບໜ້າຮ້ານ" />
          ) : (
            <p className="muted form__hint">ຍັງບໍ່ໄດ້ຖ່າຍຮູບ</p>
          )}
          <div className="form__row">
            <label className="btn btn--ghost wizard__file">
              {photo ? "ຖ່າຍຮູບໃໝ່" : "ຖ່າຍຮູບ"}
              <input type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
            </label>
            <label className="btn btn--ghost wizard__file">
              ເລືອກຈາກເຄື່ອງ
              <input type="file" accept="image/*" hidden onChange={onPhoto} />
            </label>
          </div>
        </fieldset>

        <label>
          ໝາຍເຫດ
          <textarea className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        <div className="form__gps">
          <button type="button" className="btn btn--ghost" onClick={useMyLocation} disabled={gpsBusy}>
            {gpsBusy ? "ກຳລັງຄົ້ນຫາຕຳແໜ່ງ…" : coords ? "ຄົ້ນຫາຕຳແໜ່ງໃໝ່" : "ບັນທຶກພິກັດເວລາເຂົ້າພົບ (ບໍ່ບັງຄັບ)"}
          </button>
          {gpsMsg && <p className="muted form__hint" role="status">{gpsMsg}</p>}
          {coords && !hasCoords(shop) && (
            <label className="check">
              <input type="checkbox" checked={setShopPin} onChange={(e) => setSetShopPin(e.target.checked)} />
              ໃຊ້ພິກັດນີ້ເປັນພິກັດຂອງຮ້ານ (ຮ້ານນີ້ຍັງບໍ່ມີພິກັດ)
            </label>
          )}
        </div>
      </div>

      <div className="form__footer">
        {error && <p className="alert alert--error" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? stage || "ກຳລັງບັນທຶກ…" : "ບັນທຶກການເຂົ້າພົບ"}
        </button>
      </div>
    </form>
  );
}
