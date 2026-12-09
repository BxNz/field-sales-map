import {
  arrayUnion,
  deleteField,
  doc,
  runTransaction,
} from "firebase/firestore";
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

function updateQueuedPhoto(item, photoRef, uploadError = null) {
  const visitId = item.targetVisitId || item.visitId;
  const queueId = item.queueId || item.visitId;
  return runTransaction(db, async (transaction) => {
    const visitRef = doc(db, "visits", visitId);
    const snapshot = await transaction.get(visitRef);
    if (!snapshot.exists()) {
      const error = new Error("The visit for this queued photo is not synced yet.");
      error.code = "unavailable";
      error.retryable = true;
      throw error;
    }

    const visit = snapshot.data();
    const pendingIds = Array.isArray(visit.pendingPhotoIds)
      ? visit.pendingPhotoIds
      : null;
    const changes = {};
    if (photoRef) changes.photos = arrayUnion(photoRef);
    if (uploadError) changes.photoUploadError = uploadError.message;
    else changes.photoUploadError = deleteField();

    if (pendingIds) {
      const remainingIds = pendingIds.filter((id) => id !== queueId);
      changes.pendingPhotoIds = remainingIds.length
        ? remainingIds
        : deleteField();
      changes.photoPendingCount = remainingIds.length
        ? remainingIds.length
        : deleteField();
      changes.photoPending = remainingIds.length ? true : deleteField();
    } else {
      changes.photoPending = deleteField();
      changes.photoPendingCount = deleteField();
    }

    transaction.update(visitRef, changes);
  });
}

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
      let item = {
        ...originalItem,
        queueId: originalItem.queueId || originalItem.visitId,
        targetVisitId: originalItem.targetVisitId || originalItem.visitId,
      };
      let photoRef = item.photoRef;
      if (!photoRef) {
        try {
          photoRef = await uploadVisitPhoto(item.queueId, item.blob, 60000);
        } catch (err) {
          if (err.retryable) {
            console.warn("Queued Cloudinary upload failed; it will be retried.", item.queueId, err.message);
            continue;
          }
          try {
            await updateQueuedPhoto(item, null, err);
            await removePhoto(item.queueId);
          } catch (saveErr) {
            if (saveErr.code === "not-found") {
              await removePhoto(item.queueId);
            } else {
              console.warn("Could not save the queued photo error; it will be retried.", item.queueId, saveErr);
            }
          }
          continue;
        }

        item = { ...item, photoRef };
        try {
          await enqueuePhoto(item);
        } catch (err) {
          console.warn("Could not save the Cloudinary photo ID to the local queue; it will be retried.", item.queueId, err);
          continue;
        }
      }

      try {
        await updateQueuedPhoto(item, photoRef);
        await removePhoto(item.queueId);
        sent += 1;
      } catch (err) {
        if (err.code === "not-found") {
          await removePhoto(item.queueId);
        } else {
          console.warn(
            "ส่งรูปจากคิวไม่สำเร็จ จะลองใหม่รอบหน้า",
            item.queueId,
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
