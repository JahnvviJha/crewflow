const crypto = require("crypto");
const { toFile } = require("@imagekit/nodejs");
const ApiError = require("../utils/ApiError");
const { getImageKitClient } = require("../config/imagekit");

const IMAGE_SIGNATURES = [
  {
    mime: "image/jpeg",
    extension: "jpg",
    matches(buffer) {
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );
    },
  },
  {
    mime: "image/png",
    extension: "png",
    matches(buffer) {
      const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
      return (
        buffer.length >= pngMagic.length &&
        pngMagic.every((byte, idx) => buffer[idx] === byte)
      );
    },
  },
  {
    mime: "image/webp",
    extension: "webp",
    matches(buffer) {
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
      );
    },
  },
];

function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return null;
  }
  return IMAGE_SIGNATURES.find((sig) => sig.matches(buffer)) || null;
}

function validateUploadedImage(file) {
  if (!file || !file.buffer) {
    throw new ApiError(400, "Avatar image file is required");
  }

  const detected = detectImageFormat(file.buffer);
  if (!detected) {
    throw new ApiError(
      400,
      "Invalid image content. Only real JPEG, PNG, and WebP files are allowed"
    );
  }

  if (detected.mime !== file.mimetype) {
    throw new ApiError(
      400,
      "Uploaded file content does not match the declared image type"
    );
  }

  return detected;
}

async function uploadAvatarImage(file, imagekitConfig) {
  const format = validateUploadedImage(file);
  const client = getImageKitClient(imagekitConfig);

  const safeFileName = `avatar-${crypto.randomUUID()}.${format.extension}`;
  const uploadable = await toFile(file.buffer, safeFileName, {
    type: format.mime,
  });

  const response = await client.files.upload({
    file: uploadable,
    fileName: safeFileName,
    folder: "/crewflow/avatars",
    useUniqueFileName: false,
  });

  return {
    url: response.url,
    fileId: response.fileId,
  };
}

async function deleteAvatarImage(fileId, imagekitConfig) {
  if (!fileId) {
    return;
  }
  try {
    const client = getImageKitClient(imagekitConfig);
    await client.files.delete(fileId);
  } catch (err) {
    console.warn(`[upload] Failed to delete avatar file ${fileId}:`, err.message);
  }
}

module.exports = {
  detectImageFormat,
  validateUploadedImage,
  uploadAvatarImage,
  deleteAvatarImage,
};
