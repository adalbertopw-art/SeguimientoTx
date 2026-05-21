# Patient Management Module

## 1. Architecture Overview
The Patient Management Module serves as the longitudinal identity backbone of the transplant platform. It manages demographic data, transplant lifecycle states, and longitudinal patient tracking. To adhere to environmental constraints, this module is implemented using a full-stack Express + React/Vite + TypeScript architecture, acting as a simulation for a Python/FastAPI backend.

## 2. Database Schema (Target PostgreSQL)
```sql
CREATE TABLE public.catalog_transplant_status (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    description VARCHAR(255) NOT NULL
);

CREATE TABLE public.patient (
    patient_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    medical_record_number VARCHAR(50) UNIQUE NOT NULL,
    document_type VARCHAR(20),
    document_number VARCHAR(50),
    first_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    last_name VARCHAR(100) NOT NULL,
    second_last_name VARCHAR(100),
    birth_date DATE,
    biological_sex VARCHAR(20),
    gender_identity VARCHAR(50),
    blood_type VARCHAR(10),
    rh_factor VARCHAR(5),
    ethnicity VARCHAR(50),
    language VARCHAR(50),
    marital_status VARCHAR(50),
    phone_primary VARCHAR(50),
    phone_secondary VARCHAR(50),
    whatsapp_number VARCHAR(50),
    email VARCHAR(100),
    address VARCHAR(255),
    city VARCHAR(100),
    department VARCHAR(100),
    country VARCHAR(100),
    insurance_provider VARCHAR(100),
    transplant_center VARCHAR(100),
    referring_center VARCHAR(100),
    dialysis_status BOOLEAN DEFAULT FALSE,
    dialysis_modality VARCHAR(50),
    dialysis_start_date DATE,
    transplant_status VARCHAR(50),
    transplant_date DATE,
    graft_status VARCHAR(50),
    retransplant_candidate BOOLEAN DEFAULT FALSE,
    deceased_status BOOLEAN DEFAULT FALSE,
    deceased_date DATE,
    active_followup_status BOOLEAN DEFAULT TRUE,
    consent_status BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    created_by UUID,
    updated_by UUID
);

CREATE INDEX ix_patient_mrn ON patient(medical_record_number);
CREATE INDEX ix_patient_transplant_status ON patient(transplant_status);
```

## 3. API Routes (Simulated in Express)
- `GET /api/patients` - Retrieve list of patients with search and pagination.
- `GET /api/patients/:id` - Retrieve patient details and FHIR-compatible demographics.
- `GET /api/patients/:id/timeline` - Retrieve longitudinal clinical timeline.

## 4. Frontend Components
- `PatientsList`: Datatable with search, filtering by status, and pagination.
- `PatientDetail`: Comprehensive view featuring Patient Demographics, Dialysis/Transplant context, and a **Longitudinal Timeline** plotting events (appointments, labs, transplant events).

## 5. Synchronization & Automation
The module integrates with:
- Google Sheets (via N8N API endpoints) for intake processing.
- N8N workflows for overdue appointment escalation and tacrolimus level alerts.

## 6. Deployment
Dockerized Express + Vite build using the generated `Dockerfile`.
Configured via `DATABASE_URL` environment variables.
