import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../lib/firebase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null); // users/{uid}
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setProfileReady(true);
      } else {
        setProfileReady(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      doc(db, "users", user.uid),
      { includeMetadataChanges: true },
      (snap) => {
        console.log(
          "[users doc]",
          user.uid,
          "exists:",
          snap.exists(),
          "fromCache:",
          snap.metadata.fromCache,
        );
        // ถ้าคำตอบ "ไม่มีเอกสาร" มาจากแคชในเครื่อง ให้รอคำตอบจากเซิร์ฟเวอร์ก่อน
        if (!snap.exists() && snap.metadata.fromCache) return;
        setProfile(snap.exists() ? { id: snap.id, ...snap.data() } : null);
        setProfileReady(true);
      },
      (err) => {
        console.error("อ่าน users ไม่สำเร็จ:", err.code, err.message);
        setProfile(null);
        setProfileReady(true);
      },
    );
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      profile,
      role: profile?.role ?? null,
      // ต้องมีเอกสาร users/{uid} และ active === true ถึงจะใช้งานได้
      isActive: profile?.active === true,
      loading: !authReady || !profileReady,
      login: (email, password) =>
        signInWithEmailAndPassword(auth, email.trim(), password),
      logout: () => signOut(auth),
      resetPassword: (email) => sendPasswordResetEmail(auth, email.trim()),
    }),
    [user, profile, authReady, profileReady]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth ต้องใช้ภายใน <AuthProvider>");
  return ctx;
}
