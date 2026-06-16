-- HerShield Full Database Schema
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) UNIQUE NOT NULL,
  email VARCHAR(100) UNIQUE,
  password_hash TEXT NOT NULL,
  emergency_pin_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Trusted Contacts
CREATE TABLE IF NOT EXISTS trusted_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  relationship VARCHAR(50) DEFAULT 'Other',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- SOS Alerts
CREATE TABLE IF NOT EXISTS sos_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  latitude DECIMAL(10,8),
  longitude DECIMAL(11,8),
  address TEXT,
  status VARCHAR(20) DEFAULT 'active',
  last_location_update TIMESTAMPTZ,
  triggered_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- SOS Notifications
CREATE TABLE IF NOT EXISTS sos_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sos_alert_id UUID REFERENCES sos_alerts(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES trusted_contacts(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ DEFAULT NOW(),
  acknowledged_at TIMESTAMPTZ
);

-- Incident Reports (Community Map)
CREATE TABLE IF NOT EXISTS incident_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  type VARCHAR(50) NOT NULL,
  description TEXT,
  latitude DECIMAL(10,8) NOT NULL,
  longitude DECIMAL(11,8) NOT NULL,
  severity VARCHAR(10) DEFAULT 'medium',
  time_of_incident TIMESTAMPTZ,
  reported_at TIMESTAMPTZ DEFAULT NOW()
);

-- Location Check-ins
CREATE TABLE IF NOT EXISTS location_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  latitude DECIMAL(10,8),
  longitude DECIMAL(11,8),
  message TEXT,
  arrived BOOLEAN DEFAULT FALSE,
  checked_at TIMESTAMPTZ DEFAULT NOW()
);

-- Evidence Vault
CREATE TABLE IF NOT EXISTS evidence_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(50) NOT NULL,
  file_size BIGINT,
  category VARCHAR(50) DEFAULT 'General',
  storage_path TEXT,
  encrypted BOOLEAN DEFAULT TRUE,
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);

-- Missing Person Alerts
CREATE TABLE IF NOT EXISTS missing_person_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reported_by UUID REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(100) NOT NULL,
  age INTEGER,
  gender VARCHAR(20) DEFAULT 'Female',
  last_seen TIMESTAMPTZ,
  last_location TEXT,
  description TEXT,
  vehicle TEXT,
  contact_phone VARCHAR(20) NOT NULL,
  photo_url TEXT,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- Mental Health Check-ins
CREATE TABLE IF NOT EXISTS mood_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  mood_value INTEGER NOT NULL CHECK (mood_value BETWEEN 1 AND 5),
  mood_label VARCHAR(20),
  notes TEXT,
  checked_at TIMESTAMPTZ DEFAULT NOW()
);

-- Journal Entries
CREATE TABLE IF NOT EXISTS journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cyber Reports
CREATE TABLE IF NOT EXISTS cyber_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  threat_type VARCHAR(50) NOT NULL,
  description TEXT,
  platform VARCHAR(100),
  evidence_url TEXT,
  status VARCHAR(20) DEFAULT 'submitted',
  reported_at TIMESTAMPTZ DEFAULT NOW()
);

-- AI Chat History
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(10) NOT NULL CHECK (role IN ('user','ai')),
  content TEXT NOT NULL,
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

-- Business Verifications
CREATE TABLE IF NOT EXISTS safe_businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  category VARCHAR(50) NOT NULL,
  address TEXT,
  phone VARCHAR(30),
  features TEXT[],
  verified BOOLEAN DEFAULT FALSE,
  badge VARCHAR(50) DEFAULT 'Community Verified',
  rating DECIMAL(3,2) DEFAULT 0,
  review_count INTEGER DEFAULT 0,
  nominated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Business Ratings
CREATE TABLE IF NOT EXISTS business_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES safe_businesses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  rated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(business_id, user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_incidents_location ON incident_reports(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_incidents_reported_at ON incident_reports(reported_at);
CREATE INDEX IF NOT EXISTS idx_sos_user ON sos_alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_user ON trusted_contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_mood_user ON mood_checkins(user_id, checked_at);
CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_messages(user_id, sent_at);
CREATE INDEX IF NOT EXISTS idx_evidence_user ON evidence_files(user_id);
CREATE INDEX IF NOT EXISTS idx_missing_status ON missing_person_alerts(status, created_at);

-- Seed some verified safe businesses
INSERT INTO safe_businesses (name, category, address, phone, features, verified, badge, rating, review_count)
VALUES
  ('PickMe (Women-Preferred Mode)', 'Taxi', 'Island-wide service', '0117174549',
   ARRAY['Female-only driver option','Route sharing','Emergency SOS in-app'], TRUE, 'Platinum Partner', 4.6, 2341),
  ('Cinnamon Grand Colombo', 'Hotel', '77 Galle Road, Colombo 03', '011 2437437',
   ARRAY['24/7 security','Female-only floor available','In-room safety info'], TRUE, 'Gold Verified', 4.7, 512),
  ('Women In Need (WIN) Shelter', 'Shelter', 'Colombo 05', '011 2667195',
   ARRAY['24/7 crisis support','Free accommodation','Legal help','Counselling'], TRUE, 'Gold Verified', 5.0, 89)
ON CONFLICT DO NOTHING;
