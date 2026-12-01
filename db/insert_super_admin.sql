-- Bootstrap SUPER_ADMIN, ADMIN and USER accounts (run manually after migrations).
--   Username: superadmin
--   Email:    superadmin@example.com
--   Password: SuperAdmin@123   (change after first login)
-- Run: psql "<DATABASE_URL>" -f db/insert_super_admin.sql
-- To use another password, generate a hash with:
--   uv run python -c "import bcrypt;print(bcrypt.hashpw(b'NewPass',bcrypt.gensalt()).decode())"

INSERT INTO users (username, email, hashed_password, role, created_by, is_active)
VALUES (
    'superadmin',
    'superadmin@example.com',
    '$2b$12$K0ZfzHJtJiebENQPdgElDubQy0mpM1VB8N2lpxkS6RUwgMzdEKPkm',
    'SUPER_ADMIN',
    NULL,
    TRUE
)
ON CONFLICT (username) DO NOTHING;

-- Demo ADMIN user — Email: admin@example.com / Password: Admin@123
INSERT INTO users (username, email, hashed_password, role, created_by, is_active)
VALUES (
    'admin',
    'admin@example.com',
    '$2b$12$eIcjJ9rRlzHvmcy3ZkByHOwKnMQyLzYlIzCNfGV/m.6oep1SStVS6',
    'ADMIN',
    (SELECT id FROM users WHERE username = 'superadmin'),
    TRUE
)
ON CONFLICT (username) DO NOTHING;

-- Demo USER — Email: user@example.com / Password: User@123
INSERT INTO users (username, email, hashed_password, role, created_by, is_active)
VALUES (
    'user',
    'user@example.com',
    '$2b$12$iMfrb2L8Axm9ibQvmJBC8uBWYgFqjQh/a82YqOhy4evbRvlu2YfM.',
    'USER',
    (SELECT id FROM users WHERE username = 'admin'),
    TRUE
)
ON CONFLICT (username) DO NOTHING;
