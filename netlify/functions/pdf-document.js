// GET /api/pdf/document?id=UUID — Get a single PDF with full extracted text
const { getDb } = require("./lib/db");
const { verifyToken, extractToken, response, corsHeaders } = require("./lib/auth");
const { logActivity } = require("./lib/activity");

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

  const docId = event.queryStringParameters?.id;
  if (!docId) return response(400, { error: "Document ID is required" });

  try {
    const sql = getDb();

    const [doc] = await sql`
      SELECT id, filename, file_size, page_count, word_count, char_count, extracted_text, status, created_at
      FROM pdf_documents
      WHERE id = ${docId} AND user_id = ${payload.userId}
    `;

    if (!doc) return response(404, { error: "Document not found" });

    await logActivity(payload.userId, "PDF_VIEWED", {
      resourceId: doc.id,
      resourceType: "pdf_document",
      metadata: { filename: doc.filename },
      ipAddress: event.headers?.["x-forwarded-for"] || null,
      userAgent: event.headers?.["user-agent"] || null,
    });

    return response(200, {
      document: {
        id: doc.id,
        filename: doc.filename,
        fileSize: doc.file_size,
        pageCount: doc.page_count,
        wordCount: doc.word_count,
        charCount: doc.char_count,
        extractedText: doc.extracted_text,
        status: doc.status,
        createdAt: doc.created_at,
      },
    });
  } catch (err) {
    console.error("Get document error:", err);
    return response(500, { error: "Internal server error" });
  }
};
