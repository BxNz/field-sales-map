import { useMemo } from "react";
import { MAIN, computeFunnel } from "../data/funnel";
import { statusOf } from "../lib/statuses";

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

// flip = true สำหรับตัวเลขที่ "เพิ่ม" ถือว่าไม่ดี (เช่น ไม่สนใจ) สลับสีแดง/เขียว
function Delta({ v, flip = false }) {
  if (!v) return null;
  const up = v > 0;
  return (
    <span className={`delta ${up ? "delta--up" : "delta--down"} ${flip ? "delta--flip" : ""}`} aria-label={`${up ? "ເພີ່ມຂຶ້ນ" : "ຫຼຸດລົງ"} ${Math.abs(v)}`}>
      {up ? "▲" : "▼"}{Math.abs(v)}
    </span>
  );
}

// แถบ Funnel KPI: จำนวนร้านแต่ละสถานะ + Σ (ถึงขั้นนี้หรือไกลกว่า) + ▲▼ เทียบช่วงที่เลือก
// + % แปลงขั้นต่อขั้น กดการ์ดสถานะเพื่อกรอง (เลือกได้หลายสถานะ)
export default function FunnelBar({
  shops, visits, days, setDays, active, onToggle, onClear, noGpsOn, onToggleNoGps,
}) {
  const f = useMemo(() => computeFunnel(shops, visits), [shops, visits]);
  const declined = statusOf("declined");
  const contactedNotInterested = statusOf("contacted_not_interested");

  return (
    <section className="funnel" aria-label="ສະຖານະຮ້ານ">
      <div className="kcard kcard--total">
        <button
          type="button"
          className={`kcard__main ${active.size === 0 ? "is-on" : ""}`}
          onClick={onClear}
          aria-label="ສະຖານະທັງໝົດ"
        >
          <strong>{f.total}</strong>
          <span>ຮ້ານທັງຫມົດ</span>
        </button>
        <div className="meter" role="img" aria-label={`ຂຶ້ນລະບົບແລ້ວ ${f.livePct.toFixed(1)} ເປີເຊັນ`}>
          <span style={{ width: `${Math.min(100, f.livePct)}%` }} />
        </div>
        <small>ຂຶ້ນລະບົບແລ້ວ {f.livePct.toFixed(1)}%</small>
        <select className="field field--sm" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="ເວລາປຽບທຽບ">
          <option value={7}>ປຽບທຽບ 7 ວັນ</option>
          <option value={14}>ປຽບທຽບ 14 ວັນ</option>
          <option value={30}>ປຽບທຽບ 30 ວັນ</option>
        </select>
      </div>

      <div className="stages" role="group" aria-label="ກຳນົດຕາມສະຖານະ">
        {MAIN.map((s, i) => {
          const prev = MAIN[i - 1];
          const conv = prev && f.cum[prev.key] ? pct(f.cum[s.key], f.cum[prev.key]) : null;
          const on = active.has(s.key);
          return (
            <div className="stage-wrap" key={s.key}>
              {conv !== null && <span className="conv" title={`ແປງຈາກ “${prev.label}”`}>{conv}%</span>}
              <button
                type="button"
                className={`stage ${on ? "is-on" : ""}`}
                style={{ "--c": s.color }}
                aria-pressed={on}
                onClick={() => onToggle(s.key)}
              >
                <span className="stage__label">{s.label}</span>
                <strong>
                  {f.counts[s.key]} <Delta v={f.dCount[s.key]} />
                </strong>
                {/* <small>
                  Σ {f.cum[s.key]} <Delta v={f.dCum[s.key]} /> · {pct(f.cum[s.key], f.total)}%
                </small> */}
              </button>
            </div>
          );
        })}
      </div>

      <div className="kcard kcard--side">
        <div className="side-stat">
          <strong>{f.shopsToday}</strong>
          <span>ເຂົ້າຫາມື້ນີ້ (ຮ້ານ)</span>
        </div>
        <button
          type="button"
          className={`side-stat side-stat--btn ${active.has("declined") ? "is-on" : ""}`}
          style={{ "--c": declined.color }}
          aria-pressed={active.has("declined")}
          onClick={() => onToggle("declined")}
        >
          <strong>
            {f.declined} <Delta v={f.dCount.declined} flip />
          </strong>
          <span>{declined.label}</span>
        </button>
        <button
          type="button"
          className={`side-stat side-stat--btn ${active.has("contacted_not_interested") ? "is-on" : ""}`}
          style={{ "--c": contactedNotInterested.color }}
          aria-pressed={active.has("contacted_not_interested")}
          onClick={() => onToggle("contacted_not_interested")}
          title={contactedNotInterested.label}
        >
          <strong>
            {f.counts.contacted_not_interested} <Delta v={f.dCount.contacted_not_interested} flip />
          </strong>
          <span>ຕິດຕໍ່ແລ້ວ ບໍ່ສົນໃຈ</span>
        </button>
        <button
          type="button"
          className={`side-stat side-stat--btn ${noGpsOn ? "is-on" : ""}`}
          style={{ "--c": "#d97706" }}
          aria-pressed={noGpsOn}
          onClick={onToggleNoGps}
        >
          <strong>{f.noGps}</strong>
          <span>ບໍ່ມີ GPS</span>
        </button>
      </div>
    </section>
  );
}
