// GET /api/auth/me — returns current user profile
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
    const [user] = await sql`
      SELECT id, email, full_name, created_at, updated_at FROM users WHERE id = ${payload.userId}
    `;

    if (!user) return response(404, { error: "User not found" });

    // Get stats
    const [stats] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'completed') AS completed_pdfs,
        COUNT(*) AS total_pdfs,
        COALESCE(SUM(word_count), 0) AS total_words
      FROM pdf_documents WHERE user_id = ${user.id}
    `;

    return response(200, {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        createdAt: user.created_at,
        updatedAt: user.updated_at,
      },
      stats: {
        completedPdfs: parseInt(stats.completed_pdfs),
        totalPdfs: parseInt(stats.total_pdfs),
        totalWords: parseInt(stats.total_words),
      },
    });
  } catch (err) {
    console.error("Me error:", err);
    return response(500, { error: "Internal server error" });
  }
};
