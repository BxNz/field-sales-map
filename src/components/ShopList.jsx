import { useEffect, useState } from "react";
import { hasCoords } from "../data/useShops";
import { SORTS, countActiveFilters, isDue } from "../data/shopFilters";
import { statusOf } from "../lib/statuses";

const PAGE = 100;

export default function ShopList({
  shops,
  total,
  noGps,
  filters,
  setFilters,
  statuses,
  options,
  sort,
  setSort,
  selectedId,
  onSelect,
  onReset,
  onAdd,
  hidden,
}) {
  const [limit, setLimit] = useState(PAGE);
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const activeCount = countActiveFilters(filters, statuses);
  const resetKey = JSON.stringify(filters) + [...statuses].join(",") + sort;

  useEffect(() => setLimit(PAGE), [resetKey]);

  // เลื่อนรายการให้เห็นแถวที่เลือก (เช่น เมื่อกดหมุดบนแผนที่)
  useEffect(() => {
    if (selectedId)
      document
        .getElementById(`row-${selectedId}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const visible = shops.slice(0, limit);

  return (
    <aside className="panel" aria-label="ລາຍຊື່ຮ້ານ" hidden={hidden}>
      <div className="panel__top">
        <button type="button" className="btn" onClick={onAdd}>
          + ເພີ່ມຮ້ານ
        </button>
        <input
          type="search"
          className="field"
          placeholder="ຄົ້ນຫາ ຊື່ຮ້ານ / ເບີ / ທີ່ຢູ່ / ລະຫັດ"
          value={filters.q}
          onChange={(e) => set({ q: e.target.value })}
          aria-label="ຄົ້ນຫາຮ້ານ"
        />

        <details className="filters">
          <summary>ຕົວກອງເພີ່ມ{activeCount > 0 && ` (${activeCount})`}</summary>
          <div className="filters__grid">
            <select
              className="field"
              value={filters.area}
              onChange={(e) => set({ area: e.target.value })}
              aria-label="ພື້ນທີ່"
            >
              <option value="">ພື້ນທີ່: ທັງໝົດ</option>
              {options.areas.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select
              className="field"
              value={filters.sales}
              onChange={(e) => set({ sales: e.target.value })}
              aria-label="ສາຍຂາຍ"
            >
              <option value="">ສາຍຂາຍ: ທັງໝົດ</option>
              {options.sales.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select
              className="field"
              value={filters.type}
              onChange={(e) => set({ type: e.target.value })}
              aria-label="ປະເພດຮ້ານ"
            >
              <option value="">ປະເພດ: ທັງໝົດ</option>
              {options.types.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select
              className="field"
              value={filters.gps}
              onChange={(e) => set({ gps: e.target.value })}
              aria-label="ຕຳແຫນ່ງ"
            >
              <option value="all">ຕຳແຫນ່ງ: ທັງໝົດ</option>
              <option value="yes">ມີຕຳແຫນ່ງ</option>
              <option value="no">ບໍ່ມີຕຳແຫນ່ງ</option>
            </select>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={filters.due}
              onChange={(e) => set({ due: e.target.checked })}
            />
            ສະເພາະນັດທີ່ຮອດກຳນົດ
          </label>
        </details>

        <div className="panel__bar">
          <span>
            {shops.length} / {total} ຮ້ານ
            {noGps > 0 && ` · ບໍ່ມີຕຳແຫນ່ງ ${noGps}`}
          </span>
          <select
            className="field field--sm"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="ຈັດລຽງ"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                ລຽງ: {s.label}
              </option>
            ))}
          </select>
          {activeCount > 0 || filters.q ? (
            <button type="button" className="link" onClick={onReset}>
            ຍົກເລີກຕົວກອງ
            </button>
          ) : null}
        </div>
      </div>

      <ul className="rows">
        {visible.map((s) => {
          const st = statusOf(s.status);
          const due = isDue(s);
          return (
            <li key={s.id}>
              <button
                type="button"
                id={`row-${s.id}`}
                className={`row ${s.id === selectedId ? "is-sel" : ""}`}
                onClick={() => onSelect(s)}
              >
                <span className="row__dot" style={{ background: st.color }} />
                <span className="row__main">
                  <strong>{s.name}</strong>
                  <small>
                    {[s.area, s.sales, s.phone].filter(Boolean).join(" · ")}
                  </small>
                </span>
                <span className="row__meta">
                  <span className="row__status" style={{ color: st.color }}>
                    {st.label}
                  </span>
                  {due && <span className="row__due">ນັດ {s.apptDate}</span>}
                  {!hasCoords(s) && (
                    <span className="row__nogps">ບໍ່ມີຕຳແຫນ່ງ</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
        {shops.length === 0 && (
          <li className="rows__empty">ບໍ່ພົບຮ້ານທີ່ຕົງກັບຕົວກອງ</li>
        )}
        {shops.length > limit && (
          <li>
            <button
              type="button"
              className="btn btn--ghost rows__more"
              onClick={() => setLimit((n) => n + PAGE)}
            >
              ສະແດງເພີ່ມ ({shops.length - limit} ຮ້ານທີ່ເຫຼືອ)
            </button>
          </li>
        )}
      </ul>
    </aside>
  );
}
