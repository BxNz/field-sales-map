import { arrayUnion, deleteField, doc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { enqueuePhoto, listPhotos, removePhoto } from "../lib/photoQueue";
import { CLOUDINARY_PHOTO_PREFIX, getCloudinaryConfig } from "../lib/cloudinary";

function retryableError(message, cause) {
  const error = new Error(message, cause ? { cause } : undefined);
  error.retryable = true;
  return error;
}

export async function uploadVisitPhoto(visitId, blob, timeoutMs = 20000) {
  const { cloudName, uploadPreset } = getCloudinaryConfig();
  const body = new FormData();
  body.append("file", blob, "visit.jpg");
  body.append("upload_preset", uploadPreset);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      { method: "POST", body, signal: controller.signal }
    );
  } catch (err) {
    throw retryableError(
      err.name === "AbortError" ? "Cloudinary upload timed out." : "Cloudinary network upload failed.",
      err
    );
  } finally {
    clearTimeout(timer);
  }

  let result;
  try {
    result = await response.json();
  } catch (err) {
    if (response.status >= 500 || response.status === 408 || response.status === 429) {
      throw retryableError(`Cloudinary is temporarily unavailable (HTTP ${response.status}).`, err);
    }
    throw new Error(`Cloudinary returned an invalid response (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    const detail = result?.error?.message || response.statusText;
    const message = `Cloudinary upload failed (HTTP ${response.status}): ${detail}`;
    if (response.status >= 500 || response.status === 408 || response.status === 429) {
      throw retryableError(message);
    }
    throw new Error(message);
  }

  if (typeof result.public_id !== "string" || !result.public_id) {
    throw new Error("Cloudinary upload succeeded but did not return a public photo ID.");
  }
  return `${CLOUDINARY_PHOTO_PREFIX}${result.public_id}`;
}

// Only transient/network errors are queued; configuration and Cloudinary 4xx errors surface to the form.
export async function tryUploadNow(visitId, blob) {
  getCloudinaryConfig();
  if (!navigator.onLine) return null;
  try {
    return await uploadVisitPhoto(visitId, blob);
  } catch (err) {
    if (err.retryable) {
      console.warn("Cloudinary upload failed temporarily; photo will be queued.", err.message);
      return null;
    }
    throw err;
  }
}

let flushing = false;

// Upload queued photos and link their Cloudinary IDs to visits.photos.
export async function flushPhotoQueue() {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    let queued;
    try {
      queued = await listPhotos();
    } catch (err) {
      console.warn("Could not read the queued visit photos.", err);
      return 0;
    }
    for (const originalItem of queued) {
      let item = originalItem;
      let photoRef = item.photoRef;
      if (!photoRef) {
        try {
          photoRef = await uploadVisitPhoto(item.visitId, item.blob, 60000);
        } catch (err) {
          if (err.retryable) {
            console.warn("Queued Cloudinary upload failed; it will be retried.", item.visitId, err.message);
            continue;
          }
          try {
            await updateDoc(doc(db, "visits", item.visitId), {
              photoPending: deleteField(),
              photoUploadError: err.message,
            });
            await removePhoto(item.visitId);
          } catch (saveErr) {
            console.warn("Could not save the queued photo error; it will be retried.", item.visitId, saveErr);
          }
          continue;
        }

        item = { ...item, photoRef };
        try {
          await enqueuePhoto(item);
        } catch (err) {
          console.warn("Could not save the Cloudinary photo ID to the local queue; it will be retried.", item.visitId, err);
          continue;
        }
      }

      try {
        await updateDoc(doc(db, "visits", item.visitId), {
          photos: arrayUnion(photoRef),
          photoPending: deleteField(),
          photoUploadError: deleteField(),
        });
        await removePhoto(item.visitId);
        sent += 1;
      } catch (err) {
        if (err.code === "not-found") {
          await removePhoto(item.visitId);
        } else {
          console.warn(
            "ส่งรูปจากคิวไม่สำเร็จ จะลองใหม่รอบหน้า",
            item.visitId,
            err.code || err.message
          );
        }
      }
    }
  } catch (err) {
    console.warn("Unexpected error while flushing queued visit photos.", err);
  } finally {
    flushing = false;
  }
  return sent;
}
