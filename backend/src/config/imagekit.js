const { ImageKit } = require("@imagekit/nodejs");
const ApiError = require("../utils/ApiError");

let cachedClient = null;
let cachedPrivateKey = "";

function isImageKitConfigured(imagekitConfig = {}) {
  return Boolean(imagekitConfig && imagekitConfig.privateKey);
}

/**
 * Lazily constructs the @imagekit/nodejs client only when an upload/delete runs.
 * Backend startup and automated tests work cleanly without cloud credentials.
 */
function getImageKitClient(imagekitConfig = {}) {
  if (!isImageKitConfigured(imagekitConfig)) {
    throw new ApiError(503, "Avatar upload service is not configured");
  }

  if (!cachedClient || cachedPrivateKey !== imagekitConfig.privateKey) {
    cachedClient = new ImageKit({
      privateKey: imagekitConfig.privateKey,
    });
    cachedPrivateKey = imagekitConfig.privateKey;
  }

  return cachedClient;
}

module.exports = { isImageKitConfigured, getImageKitClient };
