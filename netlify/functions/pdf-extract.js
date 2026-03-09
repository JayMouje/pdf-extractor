// POST /api/pdf/extract — Upload and extract text from PDF (base64 encoded)
const pdfParse = require("pdf-parse");
const { getDb } = require("./lib/db");
const { verifyToken, extractToken, response, corsHeaders } = require("./lib/auth");
const { logActivity } = require("./lib/activity");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(), body: "" };
  }

  if (event.httpMethod !== "POST") {
    return response(405, { error: "Method not allowed" });
  }

  const token = extractToken(event);
  if (!token) return response(401, { error: "Unauthorized" });

  const payload = await verifyToken(token);
  if (!payload) return response(401, { error: "Invalid or expired token" });

  try {
    const body = JSON.parse(event.body || "{}");
    const { fileData, filename, fileSize } = body;

    if (!fileData || !filename) {
      return response(400, { error: "fileData (base64) and filename are required" });
    }

    if (!filename.toLowerCase().endsWith(".pdf")) {
      return response(400, { error: "Only PDF files are supported" });
    }

    // Max 10MB check
    const maxBytes = 10 * 1024 * 1024;
    if (fileSize && fileSize > maxBytes) {
      return response(413, { error: "File size exceeds 10MB limit" });
    }

    const sql = getDb();

    // Create pending record
    const [doc] = await sql`
      INSERT INTO pdf_documents (user_id, filename, file_size, status)
      VALUES (${payload.userId}, ${filename}, ${fileSize || null}, 'processing')
      RETURNING id
    `;

    // Log upload activity
    await logActivity(payload.userId, "PDF_UPLOADED", {
      resourceId: doc.id,
      resourceType: "pdf_document",
      metadata: { filename, fileSize },
      ipAddress: event.headers?.["x-forwarded-for"] || null,
      userAgent: event.headers?.["user-agent"] || null,
    });

    // Decode base64 and parse PDF
    const buffer = Buffer.from(fileData, "base64");

    let pdfData;
    try {
      pdfData = await pdfParse(buffer);
    } catch (parseErr) {
      await sql`
        UPDATE pdf_documents SET status = 'failed' WHERE id = ${doc.id}
      `;
      return response(422, { error: "Failed to parse PDF. It may be encrypted or corrupted." });
    }

    const extractedText = pdfData.text || "";
    const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
    const charCount = extractedText.length;
    const pageCount = pdfData.numpages || 1;

    // Update document with extracted text
    const [updatedDoc] = await sql`
      UPDATE pdf_documents
      SET
        extracted_text = ${extractedText},
        word_count = ${wordCount},
        char_count = ${charCount},
        page_count = ${pageCount},
        status = 'completed'
      WHERE id = ${doc.id}
      RETURNING id, filename, file_size, page_count, word_count, char_count, status, created_at
    `;

    // Log extraction activity
    await logActivity(payload.userId, "PDF_EXTRACTED", {
      resourceId: doc.id,
      resourceType: "pdf_document",
      metadata: { filename, wordCount, charCount, pageCount },
      ipAddress: event.headers?.["x-forwarded-for"] || null,
      userAgent: event.headers?.["user-agent"] || null,
    });

    return response(200, {
      message: "PDF extracted successfully",
      document: {
        id: updatedDoc.id,
        filename: updatedDoc.filename,
        fileSize: updatedDoc.file_size,
        pageCount: updatedDoc.page_count,
        wordCount: updatedDoc.word_count,
        charCount: updatedDoc.char_count,
        status: updatedDoc.status,
        createdAt: updatedDoc.created_at,
      },
      extractedText,
    });
  } catch (err) {
    console.error("Extract error:", err);
    return response(500, { error: "Internal server error" });
  }
};
