import { useAuth } from "../auth/AuthContext";
import ShopMap from "./ShopMap";

const ROLE_LABEL = {
  admin: "ແອັດມິນ",
  sales: "ພະນັກງານຂາຍ",
};

export default function HomePage() {
  const { user, profile, role, isActive, logout } = useAuth();

  return (
    <div className="app">
      <header className="topbar">
        <strong className="topbar__title">ບັນທຶກການເຂົ້າຫາຮ້ານ</strong>
        <div className="topbar__user">
          <span>{profile?.name || user.email}</span>
          {role && <span className="badge">{ROLE_LABEL[role] ?? role}</span>}
          <button className="btn btn--ghost" onClick={logout}>
            ອອກຈາກລະບົບ
          </button>
        </div>
      </header>

      {!profile ? (
        <main className="content">
          <div className="notice">
            <h2>ບັນຊີນີ້ຍັງບໍ່ໄດ້ຮັບສິດໃຊ້ງານ</h2>
            <p>
              ໃຫ້ຜູ້ດຳເນີນລະບົບເພີ່ມເອກະສານ <code>users/{user.uid}</code> ໃນ
              Firestore พร้อมฟິວດ <code>name</code>, <code>role</code> (
              <code>admin</code> ຫຼື <code>sales</code>) ແລະ{" "}
              <code>active</code> = true ໄດ້ແລ້ວຫມານນี้ຈະອັບເດດຕົວເອງ
            </p>
          </div>
        </main>
      ) : !isActive ? (
        <main className="content">
          <div className="notice">
            <h2>ບັນຊີນີ້ຖືກປິດສິດໃຊ້ງານ</h2>
            <p>
              ຟິວດ <code>active</code> ຂອງເອກະສານຜູ້ໃຊ້ຕ້ອງເປັນ true  ຕິດຕາມຜູ້ດຳເນີນລະບົບເພີ່ມເອກະສານ <code>users/{user.uid}</code> ໃນ Firestore ກ່ອນ
            </p>
          </div>
        </main>
      ) : (
        <ShopMap />
      )}
    </div>
  );
}
