import { useState } from "react";
import { STATUSES, needsAppt, nextStatusKey, statusOf } from "../lib/statuses";
import { saveVisit } from "../data/saveVisit";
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
    if (!ts || Number.isNaN(when.getTime())) return "ເລືອກວັນເວລາທີ່ເຂົ້າຫາຮ້ານ";
    if (wantsAppt && !appt) return "ສະຖານະນີ້ຕ້ອງການໃຫ້ບັນທຶກວັນນັດ";
    if (!name.trim() || !phone.trim() || !address.trim())
      return "ຊື່ຮ້ານ, ເບີໂທ, ແລະ ທີ່ຢູ່ ห้ามວ່າງ ກວດและແກ້ໄຂໃຫ້ຖືກຕ້ອງກັບຮ້ານຈິງ";
    if (!confirmed) return "ຕິ๊ກຢືນຢັນວ່າກວດຂໍ້ມູນຮ້ານກັບຮ້ານຈິງແລ້ວ";
    return "";
  }

  async function onSubmit(e) {
    e.preventDefault();
    const problem = validate();
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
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
      });
      onDone(result);
    } catch (err) {
      console.error(err);
      setError(
        err.code === "permission-denied"
          ? "ไม่มีสิทธิ์บันทึก ตรวจ Security Rules และสถานะบัญชี"
          : `บันทึกไม่สำเร็จ: ${err.code || err.message}`
      );
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <p className="form__shop">
        <strong>{shop.name}</strong>
        <span className="chip" style={{ background: current.color }}>{current.label}</span>
      </p>

      <label>
        <span className="req">ວັນເວລາທີ່ເຂົ້າຫາຮ້ານ</span>
        <input className="field" type="datetime-local" value={ts} onChange={(e) => setTs(e.target.value)} />
      </label>

      <label>
        <span className="req">ສະຖານະຫຼັງຈາກການເຂົ້າຫາ</span>
        <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
      </label>
      {nextKey && nextKey !== status && (
        <button type="button" className="btn btn--ghost" onClick={() => setStatus(nextKey)}>
          ຂັ້ນຕອນຕໍ່ໄປ: {statusOf(nextKey).label}
        </button>
      )}

      {wantsAppt && (
        <label>
          <span className="req">ວັນນັດ</span>
          <input className="field" type="date" value={appt} onChange={(e) => setAppt(e.target.value)} />
        </label>
      )}

      <fieldset className="form__verify">
        <legend>ກວດຂໍ້ມູນຮ້ານໃຫ້ຖືກຕ້ອງກັບຮ້ານຈິງ</legend>
        <label>
          <span className="req">ຊື່ຮ້ານ</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span className="req">ເບີໂທ</span>
          <input className="field" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label>
          <span className="req">ທີ່ຢູ່</span>
          <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          ฉันກວດຂໍ້ມູນຂ້າມຕົວກັບຮ້ານຈິງແລ້ວ
        </label>
      </fieldset>

      <label>
        ຫມາຍເຫດ / ຂໍ້ຄວາມສັ້ນ
        <textarea className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <div className="form__gps">
        <button type="button" className="btn btn--ghost" onClick={useMyLocation} disabled={gpsBusy}>
          {gpsBusy ? "ກຳລັງຫາຕຳແໜ່ງ..." : coords ? "ຫາຕຳແໜ່ງໃໝ່" : "ບັນທຶກພิกัดตอนเข้าຮ່ວມ (ບໍ່ບັນຍາກ)"}
        </button>
        {gpsMsg && <p className="muted form__hint" role="status">{gpsMsg}</p>}
        {coords && !hasCoords(shop) && (
          <label className="check">
            <input type="checkbox" checked={setShopPin} onChange={(e) => setSetShopPin(e.target.checked)} />
            ໃຊ້ພิกัดນີ້ເປັນພື້ນທີ່ຂອງຮ້ານດ້ວຍ (ຮ້ານນີ້ຍັງບໍ່ມີພື້ນທີ່)
          </label>
        )}
      </div>

      {error && <p className="alert alert--error" role="alert">{error}</p>}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "ກຳລັງບັນທຶກ…" : "ບັນທຶກການເຂົ້າຫາ"}
      </button>
    </form>
  );
}
