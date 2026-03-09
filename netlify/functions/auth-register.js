// POST /api/auth/register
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
    const { email, password, fullName } = JSON.parse(event.body || "{}");

    if (!email || !password) {
      return response(400, { error: "Email and password are required" });
    }

    if (password.length < 8) {
      return response(400, { error: "Password must be at least 8 characters" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return response(400, { error: "Invalid email format" });
    }

    const sql = getDb();

    // Check existing user
    const existing = await sql`SELECT id FROM users WHERE email = ${email.toLowerCase()}`;
    if (existing.length > 0) {
      return response(409, { error: "User already exists with this email" });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [user] = await sql`
      INSERT INTO users (email, password_hash, full_name)
      VALUES (${email.toLowerCase()}, ${passwordHash}, ${fullName || null})
      RETURNING id, email, full_name, created_at
    `;

    const token = await signToken({ userId: user.id, email: user.email });

    // Log registration activity
    await logActivity(user.id, "USER_REGISTERED", {
      metadata: { email: user.email },
      ipAddress: event.headers?.["x-forwarded-for"] || null,
      userAgent: event.headers?.["user-agent"] || null,
    });

    return response(201, {
      message: "Account created successfully",
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    console.error("Register error:", err);
    return response(500, { error: "Internal server error" });
  }
};
