import { useEffect, useState } from "react";
import { getDownloadURL, ref } from "firebase/storage";
import { storage } from "../lib/firebase";
import { AdvancedImage } from "@cloudinary/react";
import { cloudinaryImage, cloudinaryPublicId, isCloudinaryPhoto } from "../lib/cloudinary";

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

  if (failed) return <small className="muted">ໂຫຼດຮູບບໍ່ໄດ້</small>;
  if (!url) return <span className="hist__photo hist__photo--wait" />;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img className="hist__photo" src={url} alt="ຮູບໜ້າຮ້ານ" loading="lazy" />
    </a>
  );
}

function CloudinaryPhoto({ photoRef }) {
  let image;
  try {
    image = cloudinaryImage(cloudinaryPublicId(photoRef));
  } catch {
    return <small className="muted">ໂຫຼດຮູບບໍ່ໄດ້: ກວດການຕັ້ງຄ່າ Cloudinary</small>;
  }
  const url = image.toURL();
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <AdvancedImage className="hist__photo" cldImg={image} />
    </a>
  );
}

export default function VisitPhotos({ paths = [], pending = false, uploadError = "" }) {
  if (!paths.length && !pending && !uploadError) return null;
  return (
    <div className="hist__photos">
      {paths.map((p) => (
        isCloudinaryPhoto(p)
          ? <CloudinaryPhoto key={p} photoRef={p} />
          : <Photo key={p} path={p} />
      ))}
      {pending && paths.length === 0 && (
        <small className="hist__pending">ຮູບລໍຖ້າອັບໂຫຼດ (ຈະສົ່ງເອງເມື່ອອອນລາຍ)</small>
      )}
      {uploadError && <small className="muted" role="alert">ອັບໂຫຼດຮູບບໍ່ສຳເລັດ: {uploadError}</small>}
    </div>
  );
}
