import { useEffect, useRef, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { createShop, updateShop } from "../data/saveShop";
import { getPosition } from "../lib/geo";
import { parseCoord, round6 } from "../lib/parseCoord";
import { hasCoords } from "../data/useShops";
import { SHOP_TYPES } from "../lib/shopTypes";

const VIENTIANE = [17.9757, 102.6331];
const pickIcon = L.divIcon({
  className: "pin-wrap",
  html: '<span class="pin pin--pick"></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

function ClickToPick({ onPick }) {
  useMapEvents({
    click: (e) => onPick({ lat: round6(e.latlng.lat), lng: round6(e.latlng.lng) }),
  });
  return null;
}

// เลื่อนแผนที่ไปที่หมุดเมื่อพิกัดมาจาก GPS/การวางค่า (focusKey เปลี่ยน) ไม่ใช่ตอนกดบนแผนที่เอง
function Recenter({ pin, focusKey }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (pin) map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), 17));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);
  return null;
}

function PinPicker({ pin, onPick, focusKey }) {
  return (
    <MapContainer
      center={pin ? [pin.lat, pin.lng] : VIENTIANE}
      zoom={pin ? 17 : 13}
      className="pinpicker"
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      <ClickToPick onPick={onPick} />
      <Recenter pin={pin} focusKey={focusKey} />
      {pin && (
        <Marker
          position={[pin.lat, pin.lng]}
          icon={pickIcon}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const p = e.target.getLatLng();
              onPick({ lat: round6(p.lat), lng: round6(p.lng) });
            },
          }}
        />
      )}
    </MapContainer>
  );
}

// shop = null -> เพิ่มร้านใหม่, shop = ข้อมูลร้าน -> แก้ไข
export default function ShopForm({ shop, uid, options, onDone }) {
  const editing = Boolean(shop);
  const [v, setV] = useState({
    name: shop?.name ?? "",
    code: shop?.code ?? "",
    phone: shop?.phone ?? "",
    address: shop?.address ?? "",
    area: shop?.area ?? "",
    sales: shop?.sales ?? "",
    type: shop?.type ?? "",
    apptDate: shop?.apptDate ?? "",
    pos: shop?.pos ?? "unknown",
    posNote: shop?.posNote ?? "",
    hasBranches: shop?.hasBranches ?? "unknown",
    branchNote: shop?.branchNote ?? "",
  });
  const [pin, setPin] = useState(shop && hasCoords(shop) ? { lat: shop.lat, lng: shop.lng } : null);
  const [focusKey, setFocusKey] = useState(0);
  const [coordText, setCoordText] = useState("");
  const [gpsBusy, setGpsBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [laoAddressData, setLaoAddressData] = useState(null);
  const [laoAddressError, setLaoAddressError] = useState("");

  useEffect(() => {
    let live = true;
    import("@lailao10x/lao-address")
      .then(({ default: laoAddress }) => {
        const provinces = laoAddress({ province: "all" });
        const districts = laoAddress({ province: "all", district: "all" }).map((district) => ({
          ...district,
          areaValue: `${district.dn} · ${provinces.find((province) => province.pid === district.pid)?.pn ?? ""}`,
        }));
        if (live) setLaoAddressData({ provinces, districts });
      })
      .catch((err) => {
        console.error("Could not load Lao province and district data.", err);
        if (live) setLaoAddressError("ໂຫຼດລາຍການແຂວງ/ເມືອງບໍ່ສຳເລັດ");
      });
    return () => {
      live = false;
    };
  }, []);

  const set = (patch) => setV((x) => ({ ...x, ...patch }));
  const setPinFromOutside = (p) => {
    setPin(p);
    setFocusKey((k) => k + 1);
  };

  async function useMyLocation() {
    setNote("");
    setGpsBusy(true);
    try {
      const p = await getPosition();
      setPinFromOutside({ lat: p.lat, lng: p.lng });
      setNote(`ໃຊ້ຕຳແໜ່ງປັດຈຸບັນແລ້ວ (ຄາດເຄື່ອນປະມານ ${p.accuracy} ແມັດ)`);
    } catch (err) {
      setNote(err.message);
    } finally {
      setGpsBusy(false);
    }
  }

  function applyCoordText() {
    const p = parseCoord(coordText);
    if (!p) {
      setNote("ອ່ານພິກັດບໍ່ໄດ້ ໃຫ້ໃຊ້ຮູບແບບ 17.97, 102.63 ຫຼື ລິ້ງ Google Maps ແບບເຕັມທີ່ມີ @lat,lng (ອ່ານລິ້ງສັ້ນ maps.app.goo.gl ບໍ່ໄດ້)");
      return;
    }
    setPinFromOutside(p);
    setCoordText("");
    setNote("");
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!v.name.trim()) {
      setError("ຕື່ມຊື່ຮ້ານ");
      return;
    }
    setBusy(true);
    try {
      const values = { ...v, lat: pin?.lat ?? null, lng: pin?.lng ?? null };
      if (editing) {
        const result = await updateShop(shop.id, values, uid);
        onDone({ id: shop.id, result });
      } else {
        onDone(await createShop(values, uid));
      }
    } catch (err) {
      console.error(err);
      setError(
        err.code === "permission-denied"
          ? "ບໍ່ມີສິດບັນທຶກ ກະລຸນາກວດ Security Rules ແລະ ສະຖານະບັນຊີ"
          : `ບັນທຶກບໍ່ສຳເລັດ: ${err.code || err.message}`
      );
      setBusy(false);
    }
  }

  const list = (id, items) => (
    <datalist id={id}>{items.map((x) => <option key={x} value={x} />)}</datalist>
  );
  const knownAreas = new Set((laoAddressData?.districts || []).map((district) => district.areaValue));
  const otherAreaOptions = [...new Set([...(options.areas || []), v.area].filter(Boolean))]
    .filter((area) => !knownAreas.has(area));
  const typeOptions = [...new Set([...SHOP_TYPES, v.type].filter(Boolean))];

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <label>
        <span className="req">ຊື່ຮ້ານ</span>
        <input className="field" value={v.name} onChange={(e) => set({ name: e.target.value })} autoFocus required />
      </label>
      <div className="form__row">
        <label>
          ເບີໂທ
          <input className="field" type="tel" inputMode="tel" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
        </label>
        <label>
          ລະຫັດຮ້ານ
          <input className="field" value={v.code} onChange={(e) => set({ code: e.target.value })} />
        </label>
      </div>
      <label>
        ທີ່ຢູ່ / ບ້ານ
        <input className="field" value={v.address} onChange={(e) => set({ address: e.target.value })} />
      </label>
      <div className="form__row form__row--3">
        <label>
          ພື້ນທີ່/ເມືອງ
          <select className="field" value={v.area} onChange={(e) => set({ area: e.target.value })}>
            <option value="">ເລືອກພື້ນທີ່/ເມືອງ</option>
            {!laoAddressData && <option value="" disabled>ກຳລັງໂຫຼດລາຍການ…</option>}
            {laoAddressData?.provinces.map((province) => (
              <optgroup key={province.pid} label={province.pn}>
                {laoAddressData.districts
                  .filter((district) => district.pid === province.pid)
                  .map((district) => (
                    <option key={district.did} value={district.areaValue}>{district.dn}</option>
                  ))}
              </optgroup>
            ))}
            {otherAreaOptions.length > 0 && (
              <optgroup label="ພື້ນທີ່ເກົ່າ">
                {otherAreaOptions.map((area) => <option key={area} value={area}>{area}</option>)}
              </optgroup>
            )}
          </select>
          {laoAddressError && <small className="alert alert--error" role="alert">{laoAddressError}</small>}
        </label>
        <label>
          ສາຍຂາຍ
          <input className="field" list="dl-sales" value={v.sales} onChange={(e) => set({ sales: e.target.value })} />
        </label>
        <label>
          ປະເພດຮ້ານ
          <select className="field" value={v.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">ເລືອກປະເພດຮ້ານ</option>
            {typeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
      </div>
      <label>
        ວັນນັດເຂົ້າພົບຮ້ານ
        <input
          className="field"
          type="date"
          value={v.apptDate}
          onChange={(e) => set({ apptDate: e.target.value })}
        />
      </label>
      <label>
        POS
        <select
          className="field"
          value={v.pos}
          onChange={(e) =>
            set({
              pos: e.target.value,
              ...(e.target.value === "yes" ? {} : { posNote: "" }),
            })
          }
        >
          <option value="unknown">ຍັງບໍ່ລະບຸ</option>
          <option value="yes">ມີ POS</option>
          <option value="no">ບໍ່ມີ POS</option>
        </select>
      </label>
      {v.pos === "yes" && (
        <label>
          ລາຍລະອຽດ POS
          <textarea
            className="field"
            rows={3}
            value={v.posNote}
            onChange={(e) => set({ posNote: e.target.value })}
            placeholder="ພິມລາຍລະອຽດ POS"
          />
        </label>
      )}
      <label>
        ຮ້ານນີ້ມີສາຂາບໍ?
        <select
          className="field"
          value={v.hasBranches}
          onChange={(e) => set({ hasBranches: e.target.value })}
        >
          <option value="unknown">ຍັງບໍ່ລະບຸ</option>
          <option value="yes">ມີ</option>
          <option value="no">ບໍ່ມີ</option>
        </select>
      </label>
      {v.hasBranches === "yes" && (
        <label>
          ໝາຍເຫດກ່ຽວກັບສາຂາ
          <textarea
            className="field"
            rows={3}
            value={v.branchNote}
            onChange={(e) => set({ branchNote: e.target.value })}
            placeholder="ພິມລາຍລະອຽດສາຂາ"
          />
        </label>
      )}
      {list("dl-sales", options.sales)}

      <fieldset className="form__pin">
        <legend>ຕຳແໜ່ງຮ້ານ</legend>
        <PinPicker pin={pin} onPick={setPin} focusKey={focusKey} />
        <p className="muted form__hint">
          ກົດແຜນທີ່ເພື່ອປັກຫມຸດ ລາກຫມຸດເພື່ອປັບ{" "}
          {pin ? <strong>({pin.lat}, {pin.lng})</strong> : <strong>(ຍັງບໍ່ໄດ້ປັກຫມຸດ)</strong>}
        </p>
        <div className="form__row">
          <button type="button" className="btn btn--ghost" onClick={useMyLocation} disabled={gpsBusy}>
            {gpsBusy ? "ກຳລັງຫາຕຳແໜ່ງ..." : "ໃຊ້ຕຳແໜ່ງປັດຈຸບັນ"}
          </button>
          {pin && (
            <button type="button" className="btn btn--ghost" onClick={() => setPin(null)}>
              ລຶບຕຳແໜ່ງ
            </button>
          )}
        </div>
        <div className="form__coord">
          <input
            className="field"
            placeholder="ວາງຕຳແຫນ່ງ 17.97, 102.63 ຫລື ລິ້ງ Google Maps"
            value={coordText}
            onChange={(e) => setCoordText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyCoordText();
              }
            }}
          />
          <button type="button" className="btn btn--ghost" onClick={applyCoordText} disabled={!coordText.trim()}>
            ໃຊ້ຄ່ານີ້
          </button>
        </div>
        {note && <p className="muted form__hint" role="status">{note}</p>}
      </fieldset>

      {error && <p className="alert alert--error" role="alert">{error}</p>}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "ກຳລັງບັນທຶກ…" : editing ? "ບັນທຶກການແກ້ໄຂ" : "ເພີ່ມຮ້ານ"}
      </button>
    </form>
  );
}
