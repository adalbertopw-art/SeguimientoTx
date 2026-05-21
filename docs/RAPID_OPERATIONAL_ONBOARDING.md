# Rapid Operational Onboarding Module

## 1. Adjusted Architecture
To balance enterprise-grade longitudinal integrity with rapid operational usability, the architecture implements a dual-mode ingestion strategy. 
- **Fast Path (Operational Layer)**: Allows rapid patient and appointment creation via Google Sheets sync (via n8n), CSV bulk uploads, and minimal-click UI forms.
- **Strict Path (Clinical Layer)**: Once the patient is instantiated in the longitudinal database (PostgreSQL), clinical coordinators can retroactively fill in full FHIR-compatible demographics.

## 2. Updated Database Schema
The database schemas for `patient` and `appointments` tables have been adjusted to ensure that only absolute minimum fields are strictly `NOT NULL`, while all other fields remain nullable for later enrichment.

```sql
-- Patient Table Adjustment (PostgreSQL)
ALTER TABLE public.patient 
  ALTER COLUMN document_number SET NOT NULL,
  ALTER COLUMN first_name SET NOT NULL,
  ALTER COLUMN last_name SET NOT NULL;
-- Other fields remain nullable allowing rapid < 60s creation.

-- Appointments Table Adjustment
ALTER TABLE public.appointments
  ALTER COLUMN patient_id DROP NOT NULL,
  ADD COLUMN provisional_document_number VARCHAR(50); 
  -- Allows inserting an appointment via bulk upload even if the patient record hasn't fully propagated, matching later.
```

## 3. Rapid Intake Workflow
The Rapid Intake Workflow (UI: "Quick Register") captures only:
- Document Type & Number
- First & Last Name
- Birth Date
- Biological Sex
- Primary Phone
This creates a longitudinal identity in under 60 seconds, assigning a `patient_id` (UUID), initializing a timeline, and enabling instant scheduling.

## 4. Bulk Import Engine
The Bulk Import Engine processes CSV/Excel files for both patients and appointments.
- Validates formats and phones.
- Detects duplicates using `document_number` for patients and `(patient_id, appointment_datetime)` for appointments.
- Automatically generates error reports ignoring conflicting rows but committing valid ones.

## 5. Synchronization Engine
- **Google Sheets Bidirectional Sync**: Allows nursing staff to manage a daily checklist in AppSheet/Google Sheets.
- **N8N Poller**: N8N polls the Sheet every hour (or via webhook), pushing updates to the Express `/api/appointments/bulk` and `/api/patients/bulk` endpoints.

## 6. Reminder Workflows (n8n)
Automatically triggered upon Appointment Creation:
- WhatsApp notifications sent via `n8n-nodes-base.whatsapp`.
- Email reminders via SendGrid/SMTP.
- Evaluates `no-show` risks and escalates if an appointment time passes without a "Check-in" API event.

## 7. API Routes Added
- `POST /api/patients` - Rapid single creation.
- `POST /api/patients/bulk` - Processes array of patients, handling dupe checking.
- `POST /api/appointments` - Rapid single appointment.
- `POST /api/appointments/bulk` - Receives daily schedules from Sheets/AppSheet.

## 8. Frontend Interfaces
- **Patient Module**: Added "Quick Register" dialog, "Bulk Import" drag-and-drop CSV modal.
- **Appointment Module**: Added "Quick Schedule" allowing immediate linking to a patient via Doc Number, and a "Bulk Upload" interface.

## 9. Analytics Adjustments
- Track **Onboarding Velocity**: Number of patients created via Quick Reg vs Full Flow.
- Track **Import Success Rate**: Ratio of successful bulk rows inserted vs errors.

## 10. Tests
- Unit tests validating the resolution of `provisional_document_number` to an actual `patient_id` post-insertion.
- API validation tests ensuring `first_name` and `last_name` exist for quick intake.

## 11. Deployment Updates
- Configured higher request body limits (`body-parser`) in Express to support large CSV payloads directly in memory if parsing client-side.

## 12. Documentation
This module integration strategy prioritizes nursing usability (minimizing clicks) while safely persisting sparse data into the resilient TimescaleDB/Postgres core.
