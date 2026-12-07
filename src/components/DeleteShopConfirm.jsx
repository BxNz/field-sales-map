import { useEffect, useState } from "react";
import { deleteShopCascade, listShopVisits } from "../data/deleteShop";
import { useOnline } from "../hooks/useOnline";

// ยืนยันก่อนลบร้านถาวร (Admin เท่านั้น — สิทธิ์จริงคุมด้วย Security Rules)
export default function DeleteShopConfirm({ shop, onCancel, onDone }) {
  const online = useOnline();
  const [refs, setRefs] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    listShopVisits(shop.id)
      .then((r) => live && setRefs(r))
      .catch((err) => live && setError(`ນັບປະວັດການເຂົ້າຫາບໍ່ສຳເລັດ: ${err.code || err.message}`));
    return () => {
      live = false;
    };
  }, [shop.id]);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await deleteShopCascade(shop.id, refs);
      onDone();
    } catch (err) {
      console.error(err);
      setError(
        err.code === "permission-denied"
          ? "ບໍ່ມີສິດລຶບ (ຕ້ອງເປັນ Admin) ກະລຸນາກວດ Security Rules"
          : `ລືບບໍ່ສຳເລັດ: ${err.code || err.message}`
      );
      setBusy(false);
    }
  }

  return (
    <div className="form">
      <p>
        ລືບຮ້ານ <strong>{shop.name}</strong> ຖາວອນບໍ?
      </p>
      <p className="muted">
        {refs === null && !error
          ? "ກຳລັງນັບປະວັດການເຂົ້າຫາ…"
          : refs
          ? `ປະຫວັດການເຂົ້າຫາ ${refs.length} ລາຍການຂອງຮ້ານນີ້ຈະຖືກລືບໄປນຳ ແລະ ຍ້ອນກັບບໍ່ໄດ້ ແນະນຳໃຫ້ Export ເປັນ CSV ສຳຮອງໄວ້ກ່ອນ (ໃນເຄື່ອງມື Admin)`
          : ""}
      </p>
      {!online && <p className="alert alert--warn">ຕ້ອງຕໍ່ອິນເຕີເນັດກ່ອນຈຶ່ງລືບໄດ້</p>}
      {error && <p className="alert alert--error" role="alert">{error}</p>}
      <div className="form__row">
        <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>
          ຍົກເລີກ
        </button>
        <button
          type="button"
          className="btn btn--danger"
          onClick={confirm}
          disabled={refs === null || busy || !online}
        >
          {busy ? "ກຳລັງລືບ…" : "ລືບຖາວອນ"}
        </button>
      </div>
    </div>
  );
}
