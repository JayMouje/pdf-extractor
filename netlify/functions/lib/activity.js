// Activity logger helper
const { getDb } = require("./db");

async function logActivity(userId, action, options = {}) {
  const sql = getDb();
  const { resourceId = null, resourceType = null, metadata = {}, ipAddress = null, userAgent = null } = options;

  try {
    await sql`
      INSERT INTO user_activity (user_id, action, resource_id, resource_type, metadata, ip_address, user_agent)
      VALUES (${userId}, ${action}, ${resourceId}, ${resourceType}, ${JSON.stringify(metadata)}, ${ipAddress}, ${userAgent})
    `;
  } catch (err) {
    console.error("Failed to log activity:", err.message);
  }
}

module.exports = { logActivity };
