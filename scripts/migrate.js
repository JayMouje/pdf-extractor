// Database migration script — run once to set up tables
const { neon } = require("@neondatabase/serverless");
require("dotenv").config({ path: ".env" });

async function migrate() {
  const sql = neon(process.env.DATABASE_URL);

  console.log("⏳ Running migrations...");

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name VARCHAR(255),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS pdf_documents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      filename VARCHAR(500) NOT NULL,
      file_size INTEGER,
      page_count INTEGER,
      extracted_text TEXT,
      word_count INTEGER,
      char_count INTEGER,
      status VARCHAR(50) DEFAULT 'pending',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS user_activity (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      action VARCHAR(100) NOT NULL,
      resource_id UUID,
      resource_type VARCHAR(100),
      metadata JSONB DEFAULT '{}',
      ip_address VARCHAR(45),
      user_agent TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_pdf_documents_user_id ON pdf_documents(user_id)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_user_activity_user_id ON user_activity(user_id)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_user_activity_created_at ON user_activity(created_at)
  `;

  console.log("✅ Migrations complete!");
}

migrate().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
