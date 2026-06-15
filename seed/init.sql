CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE orgs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    org_id UUID NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO orgs (id, name) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'Acme Corp'),
    ('a0000000-0000-0000-0000-000000000002', 'Globex Inc');

INSERT INTO users (email, name, org_id) VALUES
    ('alice@acme.com', 'Alice Johnson', 'a0000000-0000-0000-0000-000000000001'),
    ('bob@acme.com', 'Bob Smith', 'a0000000-0000-0000-0000-000000000001'),
    ('carol@globex.com', 'Carol Williams', 'a0000000-0000-0000-0000-000000000002');
