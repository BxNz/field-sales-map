import { useEffect, useRef, useState } from "react";
import {
  INTEREST_TYPES,
  STATUSES,
  nextStatusKey,
  statusOf,
} from "../lib/statuses";
import { newVisitId, saveVisit } from "../data/saveVisit";
import { tryUploadNow } from "../data/photos";
import { useVisits } from "../data/useVisits";
import { compressImage } from "../lib/image";
import { enqueuePhoto, removePhotosForVisit } from "../lib/photoQueue";
import { getPosition } from "../lib/geo";
import { hasCoords } from "../data/useShops";
import VisitPhotos from "./VisitPhotos";

const pad = (n) => String(n).padStart(2, "0");
const MAX_SHOP_PHOTOS = 5;
const toLocalInput = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

// ฟอร์มบันทึกการเข้าหา = ทางเดียวที่เปลี่ยนสถานะร้านได้ (สเปกหัวข้อ 3–4)
export default function VisitForm({ shop, uid, onDone }) {
  const { visits, loading: visitsLoading, error: visitsError } = useVisits(shop.id);
  const [ts, setTs] = useState(() => toLocalInput(new Date()));
  const [status, setStatus] = useState(shop.status || "wait");
  const [interestType, setInterestType] = useState(shop.interestType || "unknown");
  const [interestCondition, setInterestCondition] = useState(shop.interestCondition || "");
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
  const [photoBusy, setPhotoBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [photos, setPhotos] = useState([]);
  const photoUrls = useRef(new Set());

  useEffect(
    () => () => photoUrls.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  );

  async function onPhotos(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length || photoBusy) return;

    const available = MAX_SHOP_PHOTOS - existingShopPhotoCount - photos.length;
    if (files.length > available) {
      setError(
        `ເລືອກເພີ່ມໄດ້ອີກພຽງ ${available} ຮູບ (ສູງສຸດ ${MAX_SHOP_PHOTOS} ຮູບຕໍ່ຮ້ານ)`,
      );
      return;
    }

    setError("");
    setPhotoBusy(true);
    const createdUrls = [];
    try {
      const addedPhotos = [];
      for (const file of files) {
        const blob = await compressImage(file);
        const url = URL.createObjectURL(blob);
        createdUrls.push(url);
        photoUrls.current.add(url);
        addedPhotos.push({ blob, url });
      }
      setPhotos((currentPhotos) => [...currentPhotos, ...addedPhotos]);
    } catch (err) {
      createdUrls.forEach((url) => {
        URL.revokeObjectURL(url);
        photoUrls.current.delete(url);
      });
      setError(`ໃຊ້ຮູບນີ້ບໍ່ໄດ້: ${err.message}`);
    } finally {
      setPhotoBusy(false);
    }
  }

  function removeSelectedPhoto(url) {
    URL.revokeObjectURL(url);
    photoUrls.current.delete(url);
    setPhotos((currentPhotos) =>
      currentPhotos.filter((photo) => photo.url !== url),
    );
  }

  const current = statusOf(shop.status);
  const nextKey = nextStatusKey(shop.status || "wait", interestType);
  const uniqueShopPhotos = [
    ...new Set(
      visits
        .flatMap((visit) => (Array.isArray(visit.photos) ? visit.photos : []))
        .filter((path) => typeof path === "string" && path.length > 0),
    ),
  ];
  const pendingPhotoCount = visits.reduce(
    (count, visit) =>
      count +
      (Number.isInteger(visit.photoPendingCount)
        ? visit.photoPendingCount
        : visit.photoPending
          ? 1
          : 0),
    0,
  );
  const existingShopPhotoCount = uniqueShopPhotos.length + pendingPhotoCount;
  const remainingPhotoSlots = Math.max(
    0,
    MAX_SHOP_PHOTOS - existingShopPhotoCount - photos.length,
  );
  const existingPhotoUploadError = visits.find((visit) => visit.photoUploadError)
    ?.photoUploadError;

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
    if (visitsError)
      return "ກວດຮູບເກົ່າບໍ່ສຳເລັດ ກະລຸນາລອງເປີດຟອມໃໝ່ກ່ອນບັນທຶກ";
    if (status === "interested" && !INTEREST_TYPES.some((type) => type.key === interestType))
      return "ກະລຸນາເລືອກລັກສະນະຂອງຮ້ານທີ່ສົນໃຈ";
    if (status === "interested" && interestType === "conditions" && !interestCondition.trim())
      return "ກະລຸນາລະບຸວ່າຮ້ານມີເງື່ອນໄຂຫຍັງ";
    if (!name.trim() || !phone.trim() || !address.trim())
      return "ຊື່ຮ້ານ, ເບີໂທ ແລະ ທີ່ຢູ່ຫ້າມວ່າງ ກະລຸນາກວດ ແລະ ແກ້ໃຫ້ຖືກຕ້ອງ";
    if (!confirmed) return "ກະລຸນາໝາຍຢືນຢັນວ່າໄດ້ກວດຂໍ້ມູນກັບຮ້ານຈິງແລ້ວ";
    if (photos.length > 0 && existingShopPhotoCount + photos.length > MAX_SHOP_PHOTOS)
      return `ຈຳນວນຮູບລວມຕ້ອງບໍ່ເກີນ ${MAX_SHOP_PHOTOS} ຮູບຕໍ່ຮ້ານ`;
    if (existingShopPhotoCount + photos.length === 0)
      return "ກະລຸນາຖ່າຍຮູບໜ້າຮ້ານກ່ອນບັນທຶກ";
    return "";
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (visitsLoading || photoBusy) return;
    const problem = validate();
    setError(problem);
    if (problem) return;
    setBusy(true);
    const visitId = newVisitId();
    try {
      const uploadedPhotos = [];
      const pendingPhotoIds = [];
      for (let index = 0; index < photos.length; index += 1) {
        const selectedPhoto = photos[index];
        const queueId = `${visitId}:${index}`;
        setStage(`ກຳລັງອັບຮູບ ${index + 1}/${photos.length}…`);
        const path = await tryUploadNow(queueId, selectedPhoto.blob);
        if (path) {
          uploadedPhotos.push(path);
        } else {
          await enqueuePhoto({
            queueId,
            visitId,
            shopId: shop.id,
            blob: selectedPhoto.blob,
          });
          pendingPhotoIds.push(queueId);
        }
      }
      setStage("ກຳລັງບັນທຶກ…");
      const result = await saveVisit({
        shop,
        uid,
        ts: new Date(ts),
        status,
        interestType,
        interestCondition,
        note: note.trim(),
        verified: { name: name.trim(), phone: phone.trim(), address: address.trim() },
        coords,
        setShopPin,
        visitId,
        photos: uploadedPhotos,
        pendingPhotoIds,
      });
      onDone(result);
    } catch (err) {
      console.error(err);
      removePhotosForVisit(visitId).catch((cleanupError) =>
        console.warn(
          "Could not clear queued photos after visit save failed.",
          cleanupError,
        ),
      );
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
        {status === "interested" && (
          <label>
            <span className="req">ລັກສະນະຮ້ານທີ່ສົນໃຈ</span>
            <select
              className="field"
              value={interestType}
              onChange={(e) => setInterestType(e.target.value)}
            >
              <option value="unknown">ເລືອກລັກສະນະ</option>
              {INTEREST_TYPES.map((type) => (
                <option key={type.key} value={type.key}>{type.label}</option>
              ))}
            </select>
          </label>
        )}
        {status === "interested" && interestType === "conditions" && (
          <label>
            <span className="req">ເງື່ອນໄຂຂອງຮ້ານ</span>
            <textarea
              className="field"
              rows={3}
              value={interestCondition}
              onChange={(e) => setInterestCondition(e.target.value)}
              placeholder="ພິມວ່າຮ້ານຕ້ອງການເງື່ອນໄຂຫຍັງ"
            />
          </label>
        )}
        {nextKey && nextKey !== status && (
          <button type="button" className="btn btn--ghost" onClick={() => setStatus(nextKey)}>
            ໄປຂັ້ນຕໍ່ໄປ: {statusOf(nextKey).label}
          </button>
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
          <legend>
            <span className={existingShopPhotoCount + photos.length === 0 ? "req" : ""}>
              ຮູບໜ້າຮ້ານ ({existingShopPhotoCount + photos.length}/{MAX_SHOP_PHOTOS})
            </span>
          </legend>
          {visitsLoading ? (
            <p className="muted form__hint" role="status">ກຳລັງກວດຮູບໜ້າຮ້ານ…</p>
          ) : (
            <>
              {(uniqueShopPhotos.length > 0 ||
                pendingPhotoCount > 0 ||
                existingPhotoUploadError) && (
                <VisitPhotos
                  paths={uniqueShopPhotos}
                  pending={pendingPhotoCount > 0}
                  pendingCount={pendingPhotoCount}
                  uploadError={existingPhotoUploadError}
                />
              )}
              {existingShopPhotoCount === 0 && photos.length === 0 && (
                <p className="muted form__hint">ຍັງບໍ່ມີຮູບໜ້າຮ້ານເກົ່າ</p>
              )}
              {visitsError && (
                <p className="alert alert--error" role="alert">
                  ກວດຮູບເກົ່າບໍ່ສຳເລັດ: {visitsError.code || visitsError.message}
                </p>
              )}
              {photos.length > 0 && (
                <div className="hist__photos">
                  {photos.map((photo) => (
                    <div className="form__photo-item" key={photo.url}>
                      <img className="hist__photo" src={photo.url} alt="ຕົວຢ່າງຮູບໜ້າຮ້ານ" />
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => removeSelectedPhoto(photo.url)}
                        disabled={busy}
                      >
                        ລຶບຮູບນີ້
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="muted form__hint">
                ສາມາດເພີ່ມອີກ {remainingPhotoSlots} ຮູບ (ລວມບໍ່ເກີນ {MAX_SHOP_PHOTOS} ຮູບຕໍ່ຮ້ານ)
              </p>
              {remainingPhotoSlots > 0 && (
                <div className="form__row">
                  <label className="btn btn--ghost wizard__file">
                    {photoBusy ? "ກຳລັງກຽມຮູບ…" : "ຖ່າຍຮູບ"}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      hidden
                      disabled={photoBusy || busy}
                      onChange={onPhotos}
                    />
                  </label>
                  <label className="btn btn--ghost wizard__file">
                    ເລືອກຈາກເຄື່ອງ
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      disabled={photoBusy || busy}
                      onChange={onPhotos}
                    />
                  </label>
                </div>
              )}
            </>
          )}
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
        <button className="btn" type="submit" disabled={busy || photoBusy || visitsLoading}>
          {visitsLoading
            ? "ກຳລັງກວດຮູບໜ້າຮ້ານ…"
            : busy
              ? stage || "ກຳລັງບັນທຶກ…"
              : "ບັນທຶກການເຂົ້າພົບ"}
        </button>
      </div>
    </form>
  );
}
