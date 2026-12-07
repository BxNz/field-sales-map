import { STATUSES } from "../lib/statuses";

// แถบสรุปสถานะ: นับจำนวนร้านแต่ละสถานะ กดเพื่อกรอง (เลือกได้หลายสถานะ)
export default function StatusBar({ counts, total, active, onToggle, onClear }) {
  return (
    <div className="statusbar" role="group" aria-label="ກັ່ນຕອງຕາມສະຖານະ">
      <button
        type="button"
        className={`schip schip--all ${active.size === 0 ? "is-on" : ""}`}
        onClick={onClear}
      >
        <strong>{total}</strong>
        <span>ທັງໝົດ</span>
      </button>
      {STATUSES.map((s) => (
        <button
          key={s.key}
          type="button"
          className={`schip ${active.has(s.key) ? "is-on" : ""}`}
          style={{ "--c": s.color }}
          aria-pressed={active.has(s.key)}
          onClick={() => onToggle(s.key)}
        >
          <strong>{counts[s.key] ?? 0}</strong>
          <span>{s.label}</span>
        </button>
      ))}
    </div>
  );
}
