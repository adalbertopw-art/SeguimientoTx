# Data Persistence Architecture

## 1. Source of Truth
PostgreSQL/TimescaleDB remains the single source of truth for all clinical data. All low-code operational tools (Google Sheets, AppSheet) function solely as distributed data entry points or localized dashboards, writing back to Postgres.

## 2. Updated Database Schema 
Adding the centralized event store schema for longitudinal logging.

```sql
CREATE TABLE public.clinical_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patient(patient_id),
  related_entity_type VARCHAR(50) NOT NULL,
  related_entity_id UUID NOT NULL,
  event_type VARCHAR(100) NOT NULL,
  event_timestamp TIMESTAMPTZ DEFAULT NOW(),
  actor VARCHAR(255) NOT NULL,
  payload_json JSONB NOT NULL,
  audit_metadata JSONB
);

CREATE INDEX idx_clinical_events_patient ON public.clinical_events(patient_id);
CREATE INDEX idx_clinical_events_type ON public.clinical_events(event_type);

CREATE TABLE public.import_logs (
  log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  import_source VARCHAR(100) NOT NULL,
  imported_by VARCHAR(255),
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  record_count INT DEFAULT 0,
  validation_errors JSONB,
  sync_status VARCHAR(50) DEFAULT 'COMPLETED'
);
```

## 3. Synchronization Engine
Bidirectional synchronization achieved via **n8n orchestration**:
- Operational updates (e.g. appointment date changes) made in Postgres emit Webhooks catching AppSheet to reflect the change.
- Batch updates collected from Google Sheets via n8n's Cron triggers flow to `POST /api/appointments/bulk`.

## 4. Reminder Integration
Triggered by events in `clinical_events` table (e.g., `APPOINTMENT_ASSIGNED` or `RESCHEDULED`), sending templated WhatsApp notifications via the external provider nodes. Failed deliverables increment a retry queue.

## 5. Security & Idempotency
- Duplicate detection prevents multiple entries of the same patient (via `document_number`) or appointments (via `patient_id` and `appointment_datetime`).
- UI layers display Sync Success indicators once Postgres responds with `status: success`. No "drafts" exist independently.
