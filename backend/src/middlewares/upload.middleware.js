const multer = require("multer");
const ApiError = require("../utils/ApiError");

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const storage = multer.memoryStorage();

const multerInstance = multer({
  storage,
  limits: {
    fileSize: MAX_AVATAR_BYTES,
    files: 1,
  },
  fileFilter(req, file, callback) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return callback(
        new ApiError(400, "Only JPEG, PNG, and WebP images are allowed")
      );
    }
    return callback(null, true);
  },
});

function uploadAvatarMiddleware(req, res, next) {
  multerInstance.single("avatar")(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof ApiError) {
      return next(err);
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(new ApiError(413, "Avatar image must be 2 MB or smaller"));
      }
      if (err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT") {
        return next(
          new ApiError(400, "Upload a single image using the 'avatar' field")
        );
      }
      return next(new ApiError(400, err.message));
    }

    return next(err);
  });
}

module.exports = {
  MAX_AVATAR_BYTES,
  ALLOWED_MIME_TYPES,
  uploadAvatarMiddleware,
};
