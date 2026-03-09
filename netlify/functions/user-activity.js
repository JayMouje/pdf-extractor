// GET /api/activity — Get user activity log
const { getDb } = require("./lib/db");
const { verifyToken, extractToken, response, corsHeaders } = require("./lib/auth");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(), body: "" };
  }

  if (event.httpMethod !== "GET") {
    return response(405, { error: "Method not allowed" });
  }

  const token = extractToken(event);
  if (!token) return response(401, { error: "Unauthorized" });

  const payload = await verifyToken(token);
  if (!payload) return response(401, { error: "Invalid or expired token" });

  try {
    const sql = getDb();
    const limit = parseInt(event.queryStringParameters?.limit || "20");
    const offset = parseInt(event.queryStringParameters?.offset || "0");

    const activities = await sql`
      SELECT id, action, resource_id, resource_type, metadata, ip_address, created_at
      FROM user_activity
      WHERE user_id = ${payload.userId}
      ORDER BY created_at DESC
      LIMIT ${Math.min(limit, 100)} OFFSET ${offset}
    `;

    const [countRow] = await sql`
      SELECT COUNT(*) AS total FROM user_activity WHERE user_id = ${payload.userId}
    `;

    return response(200, {
      activities: activities.map((a) => ({
        id: a.id,
        action: a.action,
        resourceId: a.resource_id,
        resourceType: a.resource_type,
        metadata: a.metadata,
        ipAddress: a.ip_address,
        createdAt: a.created_at,
      })),
      total: parseInt(countRow.total),
      limit,
      offset,
    });
  } catch (err) {
    console.error("Activity error:", err);
    return response(500, { error: "Internal server error" });
  }
};
