import { Cloudinary } from "@cloudinary/url-gen";
import { auto } from "@cloudinary/url-gen/actions/resize";
import { autoGravity } from "@cloudinary/url-gen/qualifiers/gravity";

export const CLOUDINARY_PHOTO_PREFIX = "cloudinary:";

const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || "djlrxezj3";
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || "Kccshops";

export function getCloudinaryConfig() {
  if (!/^[a-z0-9_-]+$/i.test(cloudName)) {
    throw new Error("Cloudinary configuration is invalid: check VITE_CLOUDINARY_CLOUD_NAME.");
  }
  if (!/^[a-z0-9_-]+$/i.test(uploadPreset)) {
    throw new Error("Cloudinary configuration is invalid: check VITE_CLOUDINARY_UPLOAD_PRESET.");
  }
  return { cloudName, uploadPreset };
}

export function cloudinaryImage(publicId) {
  const { cloudName: configuredCloudName } = getCloudinaryConfig();
  return new Cloudinary({ cloud: { cloudName: configuredCloudName } })
    .image(publicId)
    .format("auto")
    .quality("auto")
    .resize(auto().gravity(autoGravity()).width(500).height(500))
}

export function isCloudinaryPhoto(photoRef) {
  return typeof photoRef === "string" && photoRef.startsWith(CLOUDINARY_PHOTO_PREFIX);
}

export function cloudinaryPublicId(photoRef) {
  return photoRef.slice(CLOUDINARY_PHOTO_PREFIX.length);
}
