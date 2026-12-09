import { hasCoords } from "../data/useShops";
import { useVisits } from "../data/useVisits";
import { isDue } from "../data/shopFilters";
import { interestTypeOf, statusOf } from "../lib/statuses";
import VisitPhotos from "./VisitPhotos";


const fmt = (t) => {
  const d = t?.toDate?.();
  return d ? d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—";
};

function Chip({ status }) {
  const st = statusOf(status);
  return <span className="chip" style={{ background: st.color }}>{st.label}</span>;
}

export default function ShopDetail({ shop, users, onBack, onVisit, onEdit, onDelete }) {
  const { visits, loading, error: visitsError } = useVisits(shop.id);
  const shopPhotoPaths = [
    ...new Set(
      visits
        .flatMap((visit) => (Array.isArray(visit.photos) ? visit.photos : []))
        .filter((path) => typeof path === "string" && path.length > 0),
    ),
  ];
  const due = isDue(shop);

  return (
    <aside className="panel detail" aria-label="ລາຍລະອຽດຮ້ານ">
      <div className="detail__head">
        <button type="button" className="link" onClick={onBack}>
          ← ລາຍການຮ້ານ
        </button>
      </div>

      <div className="detail__body">
        <h2 className="detail__name">{shop.name}</h2>
        <Chip status={shop.status} />

        <div className="detail__actions">
          <button type="button" className="btn" onClick={onVisit}>
            ບັນທຶກເຂົ້າຫາ
          </button>
          <button type="button" className="btn btn--ghost" onClick={onEdit}>
            ແກ້ໄຂຮ້ານ
          </button>
        </div>

        <dl className="kv">
          <dt>ເບີໂທ</dt>
          <dd>
            {shop.phone ? (
              <a href={`tel:${shop.phone.replace(/\s/g, "")}`}>{shop.phone}</a>
            ) : (
              "—"
            )}
          </dd>
          <dt>ທີ່ຢູ່</dt>
          <dd>{shop.address || "—"}</dd>
          <dt>ພື້ນທີ່ · ສະຖານະ</dt>
          <dd>{[shop.area, shop.sales].filter(Boolean).join(" · ") || "—"}</dd>
          {shop.status === "interested" && (
            <>
              <dt>ລັກສະນະຮ້ານທີ່ສົນໃຈ</dt>
              <dd>{interestTypeOf(shop.interestType)}</dd>
            </>
          )}
          {shop.status === "interested" && shop.interestType === "conditions" && (
            <>
              <dt>ເງື່ອນໄຂຂອງຮ້ານ</dt>
              <dd>{shop.interestCondition || "—"}</dd>
            </>
          )}
          <dt>ປະເພດ · ລະຫັດ</dt>
          <dd>{[shop.type, shop.code].filter(Boolean).join(" · ") || "—"}</dd>
          <dt>POS</dt>
          <dd>
            {shop.pos === "yes"
              ? "ມີ POS"
              : shop.pos === "no"
                ? "ບໍ່ມີ POS"
                : "ຍັງບໍ່ລະບຸ"}
          </dd>
          {shop.pos === "yes" && (
            <>
              <dt>ລາຍລະອຽດ POS</dt>
              <dd>{shop.posNote || "—"}</dd>
            </>
          )}
          <dt>ມີສາຂາ</dt>
          <dd>
            {shop.hasBranches === "yes"
              ? "ມີ"
              : shop.hasBranches === "no"
                ? "ບໍ່ມີ"
                : "ຍັງບໍ່ລະບຸ"}
          </dd>
          {shop.hasBranches === "yes" && (
            <>
              <dt>ໝາຍເຫດສາຂາ</dt>
              <dd>{shop.branchNote || "—"}</dd>
            </>
          )}
          <dt>ຕຳແໜ່ງ</dt>
          <dd>
            {hasCoords(shop) ? (
              <>
                {shop.lat}, {shop.lng}{" "}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  ນຳທາງ
                </a>
              </>
            ) : (
              "ຍັງບໍ່ມີພິກັດ (ກົດ “ແກ້ໄຂຮ້ານ” ເພື່ອປັກໝຸດ)"
            )}
          </dd>
          <dt>ວັນນັດເຂົ້າພົບ</dt>
          <dd className={due ? "is-due" : ""}>{shop.apptDate || "—"}</dd>
          <dt>ເຂົ້າຫາລ່າສູດ</dt>
          <dd>{fmt(shop.lastVisit)}</dd>
        </dl>

        <h3 className="detail__h3">ປະວັດການ</h3>
        {loading && <p className="muted">ກຳລັງໂຫລດ…</p>}
        {visitsError && (
          <p className="alert alert--error" role="alert">
            ໂຫຼດປະຫວັດບໍ່ສຳເລັດ: {visitsError.code || visitsError.message}
          </p>
        )}
        {!loading && !visitsError && visits.length === 0 && (
          <p className="muted">ຍັງບໍ່ມີປະວັດການ</p>
        )}
        <ol className="history">
          {visits.map((v) => (
            <li key={v.id} className="hist">
              <div className="hist__top">
                <strong>{fmt(v.ts)}</strong>
                <span>{users[v.by] || "—"}</span>
              </div>
              <div className="hist__flow">
                <Chip status={v.from} /> <span aria-label="ເປັນ">→</span>{" "}
                <Chip status={v.to} />
              </div>
              {v.apptDate && <div className="hist__line">ນັດ {v.apptDate}</div>}
              {v.to === "interested" && v.interestType && (
                <div className="hist__line">{interestTypeOf(v.interestType)}</div>
              )}
              {v.to === "interested" && v.interestCondition && (
                <p className="hist__note">{v.interestCondition}</p>
              )}
              {v.note && <p className="hist__note">{v.note}</p>}
              <VisitPhotos
                paths={v.photos}
                galleryPaths={shopPhotoPaths}
                pending={v.photoPending}
                pendingCount={v.photoPendingCount}
                uploadError={v.photoUploadError}
              />
              {v.verified?.changed && (
                <small className="hist__changed">ແກ້ຂໍ້ມູນຮ້ານຕອນເຂົ້າຫາ</small>
              )}
            </li>
          ))}
        </ol>
        {onDelete && (
          <div className="detail__danger">
            <button
              type="button"
              className="btn btn--danger"
              onClick={onDelete}
            >
              ລືບຮ້ານນີ້
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
