# Transplant Status Segregation & Lifecycle Architecture

## 1. Core Architectural Principle
A patient transitions across multiple transplant lifecycle phases over time, but only ONE phase is active at a time. Workflows, dashboards, alerts, monitoring rules, and remainders dynamically adapt based on the CURRENT TRANSPLANT STATUS.

## 2. Transplant Lifecycle States
1. `PRE_TRANSPLANT_EVALUATION`
2. `ACTIVE_WAITLIST`
3. `TEMPORARILY_INACTIVE_WAITLIST`
4. `TRANSPLANT_ADMISSION`
5. `POST_TRANSPLANT_EARLY`
6. `POST_TRANSPLANT_CHRONIC`
7. `GRAFT_FAILURE`
8. `RETURN_TO_DIALYSIS`
9. `RETRANSPLANT_EVALUATION`
10. `DECEASED`

## 3. Database Schema Updates (PostgreSQL / TimescaleDB)

```sql
CREATE TABLE public.transplant_episodes (
    transplant_episode_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.patient(patient_id),
    transplant_number INT NOT NULL DEFAULT 1,
    donor_type VARCHAR(50), -- LIVING, DECEASED Standard/Extended
    transplant_date DATE,
    graft_status VARCHAR(50) DEFAULT 'FUNCTIONING',
    graft_failure_date DATE,
    return_to_dialysis_date DATE,
    retransplant_candidate BOOLEAN DEFAULT FALSE,
    current_episode_status VARCHAR(50) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.patient_transplant_status (
    status_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.patient(patient_id),
    transplant_episode_id UUID REFERENCES public.transplant_episodes(transplant_episode_id),
    transplant_phase VARCHAR(100) NOT NULL,
    phase_start_date TIMESTAMPTZ DEFAULT NOW(),
    phase_end_date TIMESTAMPTZ,
    active_phase_flag BOOLEAN DEFAULT TRUE,
    transition_reason VARCHAR(255),
    transitioned_by VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure only one active phase per patient
CREATE UNIQUE INDEX idx_patient_active_phase ON public.patient_transplant_status (patient_id) WHERE active_phase_flag = TRUE;
```

## 4. Status Transition Engine
Transitions are guarded. Example flow:
`PRE_TRANSPLANT_EVALUATION` -> `ACTIVE_WAITLIST` -> `TRANSPLANT_ADMISSION` -> `POST_TRANSPLANT_EARLY`

When a graft fails, the status moves from `POST_TRANSPLANT_CHRONIC` to `GRAFT_FAILURE`, ending post-transplant lab alerts and triggering `RETURN_TO_DIALYSIS` checklists.

## 5. Workflow Segregation Engine
- **Waitlist Workflows (n8n)**: Monitor PRA, cardiovascular reassessments. No Tacrolimus/BK alerts.
- **Transplant Workflows**: Monitor Tacrolimus targets, CMV/BK PCR positivity. Stop workup completeness checks.

## 6. Dashboard Segregation
- **Waitlist Patients**: Appear in Readiness Dashboard, List.
- **Transplanted Patients**: Appear in Graft Function Dashboard, Lab Monitoring Panels.
- A user cannot see a Waitlist patient on a Post-Transplant Tacrolimus surveillance chart.

## 7. API Routes Added
- `POST /api/patients/:id/transplant-episode` - Initiate a transplant event.
- `POST /api/patients/:id/lifecycle/transition` - Transition a patient between phases with validation.
- `GET /api/lifecycle/waitlist` - Returns all waitlist cohort patients.
- `GET /api/lifecycle/post-transplant` - Returns all post-transplant cohort patients.

## 8. Clinical Event Generation
Every status change writes a log to `clinical_events`:
- payload specifies old state, new state, actor, reason, triggering corresponding sync webhooks in Google Sheets operational dashboards.
