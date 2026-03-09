// POST /api/auth/login
const bcrypt = require("bcryptjs");
const { getDb } = require("./lib/db");
const { signToken, response, corsHeaders } = require("./lib/auth");
const { logActivity } = require("./lib/activity");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(), body: "" };
  }

  if (event.httpMethod !== "POST") {
    return response(405, { error: "Method not allowed" });
  }

  try {
    const { email, password } = JSON.parse(event.body || "{}");

    if (!email || !password) {
      return response(400, { error: "Email and password are required" });
    }

    const sql = getDb();

    const [user] = await sql`
      SELECT id, email, password_hash, full_name, created_at
      FROM users
      WHERE email = ${email.toLowerCase()}
    `;

    if (!user) {
      return response(401, { error: "Invalid email or password" });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return response(401, { error: "Invalid email or password" });
    }

    const token = await signToken({ userId: user.id, email: user.email });

    // Update last seen
    await sql`UPDATE users SET updated_at = NOW() WHERE id = ${user.id}`;

    await logActivity(user.id, "USER_LOGIN", {
      metadata: { email: user.email },
      ipAddress: event.headers?.["x-forwarded-for"] || null,
      userAgent: event.headers?.["user-agent"] || null,
    });

    return response(200, {
      message: "Login successful",
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return response(500, { error: "Internal server error" });
  }
};
