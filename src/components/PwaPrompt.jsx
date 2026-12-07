import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

const DISMISS_KEY = "kcc-install-dismissed";
const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

// แถบเล็กๆ ด้านล่าง: เวอร์ชันใหม่พร้อมอัปเดต / พร้อมใช้งานออฟไลน์ / ติดตั้งลงหน้าจอ
export default function PwaPrompt() {
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // เช็กเวอร์ชันใหม่ทุกชั่วโมงสำหรับคนที่เปิดแอปค้างไว้ทั้งวัน
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });

  const [installEvt, setInstallEvt] = useState(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === "1");

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallEvt(e);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 5000);
    return () => clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  const showInstall = !dismissed && !isStandalone() && (installEvt || isIos());

  if (!needRefresh && !offlineReady && !showInstall) return null;

  return (
    <div className="pwa" role="status">
      {needRefresh ? (
        <>
          <span>มีเวอร์ชันใหม่ของแอป</span>
          <button className="btn" onClick={() => updateServiceWorker(true)}>อัปเดตตอนนี้</button>
        </>
      ) : offlineReady ? (
        <span>พร้อมใช้งานออฟไลน์แล้ว</span>
      ) : (
        <>
          {installEvt ? (
            <>
              <span>ติดตั้งแอปไว้ที่หน้าจอโฮม เปิดได้เร็วและใช้ตอนสัญญาณหลุดได้</span>
              <button
                className="btn"
                onClick={async () => {
                  installEvt.prompt();
                  await installEvt.userChoice;
                  setInstallEvt(null);
                }}
              >
                ติดตั้ง
              </button>
            </>
          ) : (
            <span>iPhone/iPad: กดปุ่มแชร์ แล้วเลือก “เพิ่มลงในหน้าจอโฮม” เพื่อติดตั้งแอป</span>
          )}
          <button className="btn btn--ghost" onClick={dismiss}>ไม่ต้องแสดงอีก</button>
        </>
      )}
    </div>
  );
}
