import { useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import { collection, getDocs, query, where } from "firebase/firestore";
import "leaflet/dist/leaflet.css";
import { useAuth } from "../auth/AuthContext";
import { db } from "../lib/firebase";
import { hasCoords, useShops } from "../data/useShops";
import { useRecentVisits } from "../data/useRecentVisits";
import { flushPhotoQueue } from "../data/photos";
import { deleteSampleShops, seedSampleShops } from "../data/seedShops";
import { statusOf } from "../lib/statuses";
import ShopDetail from "../components/ShopDetail";
import VisitPhotos from "../components/VisitPhotos";
import ShopForm from "../components/ShopForm";
import VisitForm from "../components/VisitForm";
import Modal from "../components/Modal";
import FunnelBar from "../components/FunnelBar";
import { useUsers } from "../data/useUsers";
import {
  DEFAULT_FILTERS,
  applyFilters,
  prioritizeNearbyShops,
  isDue,
  sortShops,
  uniqueValues,
} from "../data/shopFilters";
import { getPosition } from "../lib/geo";
import ShopList from "../components/ShopList";
import ImportWizard from "../components/ImportWizard";
import { exportShopsCsv, exportVisitsCsv } from "../lib/exportCsv";
import SyncStatus from "../components/SyncStatus";
import DeleteShopConfirm from "../components/DeleteShopConfirm";

const VIENTIANE = [17.9757, 102.6331];

// ไอคอนหมุดสีตามสถานะ (สร้างครั้งเดียวต่อสถานะ/สถานะนัดเลยกำหนด)
const iconCache = new Map();
function pinIcon(status, due) {
  const key = `${status}|${due}`;
  if (!iconCache.has(key)) {
    iconCache.set(
      key,
      L.divIcon({
        className: "pin-wrap",
        html: `<span class="pin ${due ? "pin--due" : ""}" style="background:${statusOf(status).color}"></span>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        popupAnchor: [0, -12],
      }),
    );
  }
  return iconCache.get(key);
}

// ปรับมุมมองให้พอดีกับร้านที่แสดง เมื่อข้อมูลมาครั้งแรกหรือเมื่อเปลี่ยนตัวกรอง
function FitBounds({ points, fitKey }) {
  const map = useMap();
  const lastKey = useRef(null);
  useEffect(() => {
    if (!points.length || lastKey.current === fitKey) return;
    lastKey.current = fitKey;
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
  }, [points, fitKey, map]);
  return null;
}

function ShopPopupPhoto({ shopId }) {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setPhotos([]);
    setLoading(true);
    setFailed(false);

    getDocs(query(collection(db, "visits"), where("shopId", "==", shopId)))
      .then((snapshot) => {
        const visits = snapshot.docs.map((visit) => visit.data());
        visits.sort(
          (a, b) => (b.ts?.toMillis?.() ?? 0) - (a.ts?.toMillis?.() ?? 0),
        );
        const photos = [
          ...new Set(
            visits
              .flatMap((visit) =>
                Array.isArray(visit.photos) ? visit.photos : [],
              )
              .filter((path) => typeof path === "string" && path.length > 0),
          ),
        ];
        if (live) setPhotos(photos);
      })
      .catch((err) => {
        console.error("โหลดรูปร้านในแผนที่ไม่สำเร็จ:", err);
        if (live) setFailed(true);
      })
      .finally(() => {
        if (live) setLoading(false);
      });

    return () => {
      live = false;
    };
  }, [shopId]);

  if (loading)
    return <small className="popup__photo-state">ກຳລັງໂຫລດຮູບ…</small>;
  if (failed)
    return <small className="popup__photo-state">ໂຫລດຮູບບໍ່ສຳເລັດ</small>;
  if (!photos.length) return null;
  return (
    <div className="popup__photo">
      <VisitPhotos paths={[photos[0]]} galleryPaths={photos} />
    </div>
  );
}

function ShopPopup({ shop, active }) {
  const st = statusOf(shop.status);
  return (
    <div className="popup">
      {active && <ShopPopupPhoto shopId={shop.id} />}
      <strong className="popup__name">{shop.name}</strong>
      <span className="popup__status" style={{ background: st.color }}>
        {st.label}
      </span>
      {shop.apptDate && (
        <p className={isDue(shop) ? "popup__due" : ""}>ນັດ: {shop.apptDate}</p>
      )}
      {shop.phone && (
        <p>
          <a href={`tel:${shop.phone.replace(/\s/g, "")}`}>{shop.phone}</a>
        </p>
      )}
      {shop.address && <p>{shop.address}</p>}
      <a
        className="popup__nav"
        href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
        target="_blank"
        rel="noreferrer"
      >
        ນຳທາງດ້ວຍ Google Maps
      </a>
    </div>
  );
}

function FocusShop({ request, shop, markerRefs, clusterRef }) {
  const map = useMap();
  useEffect(() => {
    if (!request || !shop || !hasCoords(shop)) return;
    const marker = markerRefs.current.get(shop.id);
    const group = clusterRef.current;
    try {
      if (marker && group?.zoomToShowLayer) {
        group.zoomToShowLayer(marker, () => marker.openPopup());
        return;
      }
    } catch (err) {
      console.warn("zoomToShowLayer ไม่สำเร็จ ใช้ flyTo แทน", err);
    }
    map.flyTo([shop.lat, shop.lng], Math.max(map.getZoom(), 16));
    map.once("moveend", () => markerRefs.current.get(shop.id)?.openPopup());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, shop?.id]);
  return null;
}

function CurrentLocation({ position }) {
  const map = useMap();

  useEffect(() => {
    if (!position) return;
    map.flyTo(
      [position.lat, position.lng],
      Math.max(map.getZoom(), 15),
      { duration: 0.6 },
    );
  }, [map, position]);

  if (!position) return null;
  return (
    <>
      <Circle
        center={[position.lat, position.lng]}
        radius={position.accuracy || 30}
        pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.12, weight: 1 }}
      />
      <CircleMarker
        center={[position.lat, position.lng]}
        radius={8}
        pathOptions={{ color: "#ffffff", fillColor: "#2563eb", fillOpacity: 1, weight: 3 }}
      >
        <Popup>
          <strong>ທ່ານຢູ່ທີ່ນີ້</strong>
          <br />
          {position.lat.toFixed(6)}, {position.lng.toFixed(6)}
          <br />
          ຄວາມຄາດເຄື່ອນປະມານ {Math.round(position.accuracy)} ແມັດ
        </Popup>
      </CircleMarker>
    </>
  );
}

export default function ShopMap() {
  const { user, role } = useAuth();
  const { shops, loading, error, pending } = useShops(true);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [active, setActive] = useState(() => new Set());
  const [sort, setSort] = useState("name");
  const [selectedId, setSelectedId] = useState(null);
  const [popupShopId, setPopupShopId] = useState(null);
  const [mobileFunnelOpen, setMobileFunnelOpen] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [isSatellite, setIsSatellite] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [nearbyEnabled, setNearbyEnabled] = useState(false);
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState(5);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [nearbyError, setNearbyError] = useState("");
  const [focusReq, setFocusReq] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [form, setForm] = useState(null);
  const [toast, setToast] = useState("");
  const users = useUsers(true);
  useEffect(() => {
    const run = () => {
      flushPhotoQueue().catch((err) =>
        console.warn("Could not flush queued photos.", err),
      );
    };
    run();
    window.addEventListener("online", run);
    const timer = setInterval(run, 60000);
    return () => {
      window.removeEventListener("online", run);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const updateKeyboardInset = () => {
      const inset =
        document.documentElement.clientHeight -
        viewport.height -
        viewport.offsetTop;
      setKeyboardInset(inset > 100 ? inset : 0);
    };

    updateKeyboardInset();
    viewport.addEventListener("resize", updateKeyboardInset);
    viewport.addEventListener("scroll", updateKeyboardInset);
    window.addEventListener("resize", updateKeyboardInset);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      viewport.removeEventListener("scroll", updateKeyboardInset);
      window.removeEventListener("resize", updateKeyboardInset);
    };
  }, []);
  const [days, setDays] = useState(7);
  const recentVisits = useRecentVisits(days);
  const markerRefs = useRef(new Map());
  const clusterRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [showImport, setShowImport] = useState(false);
  const options = useMemo(
    () => ({
      areas: uniqueValues(shops, "area"),
      sales: uniqueValues(shops, "sales"),
      types: uniqueValues(shops, "type"),
    }),
    [shops],
  );

  // ตัวกรองชุดเดียวใช้ทั้งแผนที่และรายการ
  const filtered = useMemo(() => {
    const sorted = sortShops(applyFilters(shops, filters, active), sort);
    return prioritizeNearbyShops(
      sorted,
      nearbyEnabled ? currentLocation : null,
      nearbyRadiusKm,
    );
  }, [shops, filters, active, sort, currentLocation, nearbyEnabled, nearbyRadiusKm]);

  const onMap = useMemo(() => filtered.filter(hasCoords), [filtered]);
  const noGps = filtered.length - onMap.length;
  const points = useMemo(() => onMap.map((s) => [s.lat, s.lng]), [onMap]);
  const fitKey = `${[...active].sort().join(",")}|${JSON.stringify(filters)}|${shops.length ? "data" : "empty"}`;
  const focusShop = focusReq ? shops.find((s) => s.id === focusReq.id) : null;

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setActive(new Set());
  };
  async function toggleNearby() {
    if (nearbyEnabled) {
      setNearbyEnabled(false);
      return;
    }

    setNearbyBusy(true);
    setNearbyError("");
    try {
      const position = await getPosition();
      setCurrentLocation(position);
      setNearbyEnabled(true);
    } catch (err) {
      setNearbyError(err.message || "ຄົ້ນຫາຕຳແໜ່ງບໍ່ສຳເລັດ");
    } finally {
      setNearbyBusy(false);
    }
  }
  const focusOn = (id) => {
    setSelectedId(id);
    setFocusReq({ id, nonce: Date.now() });
  };
  const selectShop = (shop) => {
    focusOn(shop.id);
    setDetailId(shop.id);
    setMobilePanelOpen(true);
  };
  const detailShop = detailId
    ? (shops.find((s) => s.id === detailId) ?? null)
    : null;
  const formShop = form?.id
    ? (shops.find((s) => s.id === form.id) ?? null)
    : null;

  function showToast(result, text = "ບັນທຶກແລ້ວ") {
    setToast(
      result === "queued" ? "ບັນທຶກໃນເຄື່ອງແລ້ວ ຈະຊິງຄ໌ເມື່ອອອນລາຍ" : text,
    );
  }

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toggle = (key) =>
    setActive((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  async function run(label, fn) {
    setBusy(label);
    setMsg("");
    try {
      setMsg(await fn());
    } catch (err) {
      console.error(err);
      setMsg(`ບໍ່ສຳເລັດ: ${err.code || err.message}`);
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="mappage">
      <SyncStatus pendingShops={pending} />
      <div className="mobile-funnel">
        <button
          type="button"
          className="mobile-funnel__toggle"
          aria-expanded={mobileFunnelOpen}
          aria-controls="mobile-funnel-content"
          onClick={() => setMobileFunnelOpen((open) => !open)}
        >
          <span>ສະຫຼຸບສະຖານະຮ້ານ</span>
          <span>{mobileFunnelOpen ? "ຊ່ອນ ▲" : "ເປີດ ▼"}</span>
        </button>
        <div
          id="mobile-funnel-content"
          className={`mobile-funnel__content ${mobileFunnelOpen ? "is-open" : ""}`}
        >
          <FunnelBar
            shops={shops}
            visits={recentVisits}
            days={days}
            setDays={setDays}
            active={active}
            onToggle={toggle}
            onClear={() => setActive(new Set())}
            noGpsOn={filters.gps === "no"}
            onToggleNoGps={() =>
              setFilters((f) => ({ ...f, gps: f.gps === "no" ? "all" : "no" }))
            }
          />
        </div>
      </div>

      {error && (
        <p className="alert alert--error" role="alert">
          ໂຫລດຂໍ້ມຸນຮ້ານບໍ່ສຳເລັດ ({error.code}) ກວດ Security Rules ຂອງ shops
        </p>
      )}

      <div className="workspace">
        <div className="mapbox">
          <button
            type="button"
            className="map-layer-toggle"
            aria-pressed={isSatellite}
            onClick={() => setIsSatellite((current) => !current)}
          >
            {isSatellite ? "ແຜນທີ່" : "ດາວທຽມ"}
          </button>
          <MapContainer
            center={VIENTIANE}
            zoom={12}
            className="leaflet-fill"
            preferCanvas
          >
            {isSatellite ? (
              <TileLayer
                key="satellite"
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                attribution='Imagery &copy; <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics, and the GIS User Community'
                maxZoom={19}
                crossOrigin
              />
            ) : (
              <TileLayer
                key="street"
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                maxZoom={19}
                crossOrigin
              />
            )}
            <FitBounds points={points} fitKey={fitKey} />
            <FocusShop
              request={focusReq}
              shop={focusShop}
              markerRefs={markerRefs}
              clusterRef={clusterRef}
            />
            <CurrentLocation position={currentLocation} />
            <MarkerClusterGroup
              ref={clusterRef}
              chunkedLoading
              maxClusterRadius={50}
            >
              {onMap.map((s) => (
                <Marker
                  key={s.id}
                  ref={(m) =>
                    m
                      ? markerRefs.current.set(s.id, m)
                      : markerRefs.current.delete(s.id)
                  }
                  position={[s.lat, s.lng]}
                  icon={pinIcon(s.status || "wait", isDue(s))}
                  eventHandlers={{
                    click: () => {
                      setSelectedId(s.id);
                      setDetailId(s.id);
                      setMobilePanelOpen(false);
                    },
                    popupopen: () => setPopupShopId(s.id),
                    popupclose: () =>
                      setPopupShopId((id) => (id === s.id ? null : id)),
                  }}
                >
                  <Popup>
                    <ShopPopup shop={s} active={popupShopId === s.id} />
                  </Popup>
                </Marker>
              ))}
            </MarkerClusterGroup>
          </MapContainer>

          {loading && <div className="mapbox__overlay">ກຳລັງໂຫລດ…</div>}
          {!loading && shops.length === 0 && !error && (
            <div className="mapbox__overlay mapbox__overlay--empty">
              ຍັງບໍ່ຮ້ານຄ້າໃນລະບົບ
              {role === "admin" &&
                " — ກົດ “ເພີ່ມຮ້ານຕົວຢ່າງ” ດ້ານລຸ່ມເພື່ອທົດສອບແຜນທີ່"}
            </div>
          )}
        </div>
        <div
          className={`side ${mobilePanelOpen ? "side--mobile-open" : ""}`}
          style={{ "--keyboard-inset": `${keyboardInset}px` }}
        >
          <button
            type="button"
            className="mobile-panel-toggle"
            aria-expanded={mobilePanelOpen}
            onClick={() => setMobilePanelOpen((open) => !open)}
          >
            <span>
              {mobilePanelOpen
                ? "ຊ່ອນ"
                : detailShop
                  ? "ເປີດລາຍລະອຽດ"
                  : "ລາຍຊື່ຮ້ານ"}
            </span>
            <span>
              {detailShop ? detailShop.name : `${filtered.length} ຮ້ານ`}
            </span>
          </button>
          <ShopList
            hidden={Boolean(detailShop)}
            shops={filtered}
            total={shops.length}
            noGps={noGps}
            filters={filters}
            setFilters={setFilters}
            statuses={active}
            options={options}
            sort={sort}
            setSort={setSort}
            selectedId={selectedId}
            onSelect={selectShop}
            onReset={resetFilters}
            onAdd={() => setForm({ type: "new" })}
            currentLocation={currentLocation}
            nearbyEnabled={nearbyEnabled}
            nearbyRadiusKm={nearbyRadiusKm}
            setNearbyRadiusKm={setNearbyRadiusKm}
            nearbyBusy={nearbyBusy}
            nearbyError={nearbyError}
            onToggleNearby={toggleNearby}
          />
          {detailShop && (
            <ShopDetail
              shop={detailShop}
              users={users}
              onBack={() => setDetailId(null)}
              onVisit={() => setForm({ type: "visit", id: detailShop.id })}
              onEdit={() => setForm({ type: "edit", id: detailShop.id })}
              onDelete={
                role === "admin"
                  ? () => setForm({ type: "delete", id: detailShop.id })
                  : undefined
              }
            />
          )}
        </div>
      </div>

      {form && (form.type === "new" || formShop) && (
        <Modal
          title={
            form.type === "new"
              ? "ເພີ່ມຮ້ານໃໝ່"
              : form.type === "edit"
                ? "ແກ້ໄຂຮ້ານ"
                : form.type === "delete"
                  ? "ລືບຮ້ານ"
                  : "ບັນທຶກການເຂົ້າຫາ"
          }
          onClose={() => setForm(null)}
          cardClassName="modal__card--form"
          bodyClassName={form.type === "visit" ? "modal__body--visit" : ""}
        >
          {form.type === "delete" ? (
            <DeleteShopConfirm
              shop={formShop}
              onCancel={() => setForm(null)}
              onDone={() => {
                setForm(null);
                setDetailId(null);
                setSelectedId(null);
                showToast("synced", "ລືບຮ້ານແລ້ວ");
              }}
            />
          ) : form.type === "visit" ? (
            <VisitForm
              shop={formShop}
              uid={user.uid}
              onDone={(result) => {
                setForm(null);
                showToast(result, "ບັນທຶກການເຂົ້າຫາ");
              }}
            />
          ) : (
            <ShopForm
              shop={form.type === "edit" ? formShop : null}
              uid={user.uid}
              options={options}
              onDone={({ id, result }) => {
                setForm(null);
                showToast(
                  result,
                  form.type === "new" ? "ເພີ່ມຮ້ານແລ້ວ" : "ບັນທຶກການແກ້ໄຂແລ້ວ",
                );
                if (form.type === "new") {
                  setDetailId(id);
                  focusOn(id);
                }
              }}
            />
          )}
        </Modal>
      )}
      {showImport && (
        <Modal
          title="ນຳເຂົ້າຮ້ານຈາກ Excel / CSV"
          onClose={() => setShowImport(false)}
        >
          <ImportWizard
            shops={shops}
            uid={user.uid}
            onClose={() => setShowImport(false)}
          />
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      {role === "admin" && (
        <details className="devtools">
          <summary>ເຄື່ອງມື(Admin)</summary>
          {/* <div className="devtools__row">
            <button
              className="btn btn--ghost"
              disabled={Boolean(busy)}
              onClick={() =>
                run("seed", async () => {
                  await seedSampleShops(user.uid, 40);
                  return "ເພີ່ມຮ້ານຕົວຢ່າງ 40 ຮ້ານແລ້ວ";
                })
              }
            >
              {busy === "seed" ? "ກຳລັງເພີ່ມ…" : "ເພີ່ມຮ້ານຕົວຢ່າງ 40 ຮ້ານ"}
            </button>
            <button
              className="btn btn--ghost"
              disabled={Boolean(busy)}
              onClick={() =>
                run(
                  "del",
                  async () =>
                    `ລືບຮ້ານຕົວຢ່າງ ${await deleteSampleShops()} ຮ້ານແລ້ວ`,
                )
              }
            >
              {busy === "del" ? "ກຳລັງລືບ…" : "ລືບຮ້ານຕົວຢ່າງທັງຫມົດ"}
            </button>
            {msg && <span className="muted devtools__msg">{msg}</span>}
          </div> */}
          {/* <div className="devtools__row"> */}
          <button
            className="btn btn--ghost"
            onClick={() => setShowImport(true)}
          >
            ນຳເຂົ້າ Excel / CSV
          </button>
          <button
            className="btn btn--ghost"
            disabled={Boolean(busy)}
            onClick={() =>
              run(
                "exp1",
                async () => `Export ຂໍ້ມູນຮ້ານ ${exportShopsCsv(shops)} ຮ້ານແລ້ວ`,
              )
            }
          >
            Export ຂໍ້ມູນຮ້ານ (CSV)
          </button>
          <button
            className="btn btn--ghost"
            disabled={Boolean(busy)}
            onClick={() =>
              run(
                "exp2",
                async () =>
                  `Export ຂໍ້ມູນ ${await exportVisitsCsv(shops, users)} ລາຍການແລ້ວ`,
              )
            }
          >
            Export ຂໍ້ມູນການເຂົ້າຫາ (CSV)
          </button>
          {/* ปุ่มเพิ่ม/ลบร้านตัวอย่างเดิมต่อท้ายตรงนี้ */}
        </details>
      )}
    </div>
  );
}
