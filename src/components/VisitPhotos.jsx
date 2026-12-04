import { useEffect, useState } from "react";
import { getDownloadURL, ref } from "firebase/storage";
import { storage } from "../lib/firebase";

const cache = new Map(); // path -> download URL

function Photo({ path }) {
  const [url, setUrl] = useState(cache.get(path) || "");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (url) return;
    let live = true;
    getDownloadURL(ref(storage, path))
      .then((u) => {
        cache.set(path, u);
        if (live) setUrl(u);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [path, url]);

  if (failed) return <small className="muted">โหลดรูปไม่ได้</small>;
  if (!url) return <span className="hist__photo hist__photo--wait" />;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img className="hist__photo" src={url} alt="รูปหน้าร้าน" loading="lazy" />
    </a>
  );
}

export default function VisitPhotos({ paths = [], pending = false }) {
  if (!paths.length && !pending) return null;
  return (
    <div className="hist__photos">
      {paths.map((p) => (
        <Photo key={p} path={p} />
      ))}
      {pending && paths.length === 0 && (
        <small className="hist__pending">รูปรออัปโหลด (จะส่งให้เองเมื่อออนไลน์)</small>
      )}
    </div>
  );
}
