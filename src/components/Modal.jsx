import { useEffect } from "react";

export default function Modal({ title, onClose, children, cardClassName = "", bodyClassName = "" }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal__backdrop" onClick={onClose} />
      <div className={`modal__card ${cardClassName}`.trim()}>
        <header className="modal__head">
          <h2>{title}</h2>
          <button type="button" className="btn btn--ghost" onClick={onClose} aria-label="ปิด">
            ✕
          </button>
        </header>
        <div className={`modal__body ${bodyClassName}`.trim()}>{children}</div>
      </div>
    </div>
  );
}
