/**
 * Shared server-side visibility rules for read-only public demo sessions.
 * Keeps private non-demo administrator accounts hidden across every
 * demo-accessible endpoint without relying on hardcoded email exclusions.
 */
const PRIVATE_ADMIN_EXCLUSION = { role: "admin", isDemo: { $ne: true } };

function buildEmployeeVisibilityFilter(requester) {
  return requester?.isDemo ? { $nor: [PRIVATE_ADMIN_EXCLUSION] } : {};
}

function isPrivateAdminDoc(doc) {
  return Boolean(doc && doc.role === "admin" && !doc.isDemo);
}

function shouldHideUserFromDemo(doc, requester) {
  return Boolean(requester?.isDemo && isPrivateAdminDoc(doc));
}

module.exports = {
  PRIVATE_ADMIN_EXCLUSION,
  buildEmployeeVisibilityFilter,
  isPrivateAdminDoc,
  shouldHideUserFromDemo,
};
