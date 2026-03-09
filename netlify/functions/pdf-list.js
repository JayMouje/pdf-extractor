// GET /api/pdf/list — Get all PDFs for current user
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

    const documents = await sql`
      SELECT id, filename, file_size, page_count, word_count, char_count, status, created_at
      FROM pdf_documents
      WHERE user_id = ${payload.userId}
      ORDER BY created_at DESC
      LIMIT 50
    `;

    return response(200, {
      documents: documents.map((d) => ({
        id: d.id,
        filename: d.filename,
        fileSize: d.file_size,
        pageCount: d.page_count,
        wordCount: d.word_count,
        charCount: d.char_count,
        status: d.status,
        createdAt: d.created_at,
      })),
      total: documents.length,
    });
  } catch (err) {
    console.error("List error:", err);
    return response(500, { error: "Internal server error" });
  }
};
