import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getDownloadURL, ref } from "firebase/storage";
import { storage } from "../lib/firebase";
import { AdvancedImage } from "@cloudinary/react";
import { cloudinaryImage, cloudinaryPublicId, isCloudinaryPhoto } from "../lib/cloudinary";
import Modal from "./Modal";

const cache = new Map(); // path -> download URL

function Photo({ path, onSelect }) {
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
    <button
      type="button"
      className="hist__photo-button"
      onClick={() => onSelect(path)}
      aria-label="ເປີດເບິ່ງຮູບໜ້າຮ້ານ"
    >
      <img className="hist__photo" src={url} alt="ຮູບໜ້າຮ້ານ" loading="lazy" />
    </button>
  );
}

function CloudinaryPhoto({ photoRef, onSelect }) {
  let image;
  try {
    image = cloudinaryImage(cloudinaryPublicId(photoRef));
  } catch {
    return <small className="muted">ໂຫຼດຮູບບໍ່ໄດ້: ກວດການຕັ້ງຄ່າ Cloudinary</small>;
  }
  return (
    <button
      type="button"
      className="hist__photo-button"
      onClick={() => onSelect(photoRef)}
      aria-label="ເປີດເບິ່ງຮູບໜ້າຮ້ານ"
    >
      <AdvancedImage className="hist__photo" cldImg={image} />
    </button>
  );
}

function PhotoViewer({ path }) {
  const [resolved, setResolved] = useState(null);

  useEffect(() => {
    let live = true;
    setResolved(null);

    async function load() {
      try {
        let url;
        if (isCloudinaryPhoto(path)) {
          url = cloudinaryImage(cloudinaryPublicId(path)).toURL();
        } else {
          url = cache.get(path) || await getDownloadURL(ref(storage, path));
          cache.set(path, url);
        }
        if (live) setResolved({ path, url });
      } catch {
        if (live) setResolved({ path, failed: true });
      }
    }

    load();
    return () => {
      live = false;
    };
  }, [path]);

  if (!resolved || resolved.path !== path)
    return <span className="photo-viewer__state" role="status">ກຳລັງໂຫຼດຮູບ…</span>;
  if (resolved.failed)
    return <span className="photo-viewer__state" role="alert">ໂຫຼດຮູບບໍ່ໄດ້</span>;

  return (
    <img
      className="photo-modal__image"
      src={resolved.url}
      alt="ຮູບໜ້າຮ້ານ"
      onError={() => setResolved({ path, failed: true })}
    />
  );
}

export default function VisitPhotos({
  paths = [],
  galleryPaths,
  pending = false,
  pendingCount = 0,
  uploadError = "",
}) {
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const touchStartX = useRef(null);
  const photoPaths = [...new Set(
    (galleryPaths || paths).filter((path) => typeof path === "string" && path.length > 0),
  )];

  function showPhoto(path) {
    const index = photoPaths.indexOf(path);
    if (index >= 0) setSelectedIndex(index);
  }

  function movePhoto(direction) {
    setSelectedIndex((index) =>
      (index + direction + photoPaths.length) % photoPaths.length,
    );
  }

  useEffect(() => {
    if (selectedIndex < 0 || photoPaths.length < 2) return undefined;
    const onKeyDown = (event) => {
      const direction =
        event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (!direction) return;
      event.preventDefault();
      setSelectedIndex((index) =>
        (index + direction + photoPaths.length) % photoPaths.length,
      );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIndex, photoPaths.length]);

  if (!paths.length && !pending && !uploadError) return null;
  return (
    <>
      <div className="hist__photos">
        {paths.map((p) => (
          isCloudinaryPhoto(p)
            ? <CloudinaryPhoto key={p} photoRef={p} onSelect={showPhoto} />
            : <Photo key={p} path={p} onSelect={showPhoto} />
        ))}
        {pending && (
          <small className="hist__pending">
            {pendingCount > 1
              ? `ມີຮູບ ${pendingCount} ຮູບລໍຖ້າອັບໂຫຼດ`
              : "ມີຮູບລໍຖ້າອັບໂຫຼດ"}
          </small>
        )}
        {uploadError && <small className="muted" role="alert">ອັບໂຫຼດຮູບບໍ່ສຳເລັດ: {uploadError}</small>}
      </div>
      {selectedIndex >= 0 && selectedIndex < photoPaths.length &&
        createPortal(
          <Modal
            title={
              photoPaths.length > 1
                ? `ເບິ່ງຮູບໜ້າຮ້ານ ${selectedIndex + 1}/${photoPaths.length}`
                : "ເບິ່ງຮູບໜ້າຮ້ານ"
            }
            onClose={() => setSelectedIndex(-1)}
            cardClassName="modal__card--photo"
            bodyClassName="modal__body--photo"
          >
            <div
              className={`photo-viewer${photoPaths.length > 1 ? "" : " photo-viewer--single"}`}
              onTouchStart={(event) => {
                touchStartX.current = event.changedTouches[0]?.clientX ?? null;
              }}
              onTouchEnd={(event) => {
                const startX = touchStartX.current;
                touchStartX.current = null;
                const endX = event.changedTouches[0]?.clientX;
                if (startX !== null && endX !== undefined && Math.abs(endX - startX) > 50)
                  movePhoto(endX < startX ? 1 : -1);
              }}
            >
              {photoPaths.length > 1 && (
                <button
                  type="button"
                  className="photo-viewer__nav"
                  onClick={() => movePhoto(-1)}
                  aria-label="ເບິ່ງຮູບກ່ອນ"
                >
                  ‹
                </button>
              )}
              <PhotoViewer path={photoPaths[selectedIndex]} />
              {photoPaths.length > 1 && (
                <button
                  type="button"
                  className="photo-viewer__nav"
                  onClick={() => movePhoto(1)}
                  aria-label="ເບິ່ງຮູບຖັດໄປ"
                >
                  ›
                </button>
              )}
              {photoPaths.length > 1 && (
                <span className="photo-viewer__count" aria-live="polite">
                  {selectedIndex + 1} / {photoPaths.length}
                </span>
              )}
            </div>
          </Modal>,
          document.body,
        )}
    </>
  );
}
