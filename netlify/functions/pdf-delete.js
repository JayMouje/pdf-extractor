// DELETE /api/pdf/delete?id=UUID — Delete a PDF document
const { getDb } = require("./lib/db");
const { verifyToken, extractToken, response, corsHeaders } = require("./lib/auth");
const { logActivity } = require("./lib/activity");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(), body: "" };
  }

  if (event.httpMethod !== "DELETE") {
    return response(405, { error: "Method not allowed" });
  }

  const token = extractToken(event);
  if (!token) return response(401, { error: "Unauthorized" });

  const payload = await verifyToken(token);
  if (!payload) return response(401, { error: "Invalid or expired token" });

  const docId = event.queryStringParameters?.id;
  if (!docId) return response(400, { error: "Document ID is required" });

  try {
    const sql = getDb();

    const [doc] = await sql`
      DELETE FROM pdf_documents
      WHERE id = ${docId} AND user_id = ${payload.userId}
      RETURNING id, filename
    `;

    if (!doc) return response(404, { error: "Document not found" });

    await logActivity(payload.userId, "PDF_DELETED", {
      resourceId: docId,
      resourceType: "pdf_document",
      metadata: { filename: doc.filename },
      ipAddress: event.headers?.["x-forwarded-for"] || null,
      userAgent: event.headers?.["user-agent"] || null,
    });

    return response(200, { message: "Document deleted successfully" });
  } catch (err) {
    console.error("Delete error:", err);
    return response(500, { error: "Internal server error" });
  }
};
