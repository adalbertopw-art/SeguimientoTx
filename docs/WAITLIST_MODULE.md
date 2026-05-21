# Transplant Waiting List Module

## 1. Architecture Overview
The Transplant Waiting List Module is a crucial operational engine designed to track candidates, monitor transplant eligibility, manage sensitization, and prepare for allocation. While the target architecture necessitates FastAPI and PostgreSQL, this environment simulates the REST APIs via an Express/Node.js backend, coupled with a React/Vite frontend.

## 2. Database Schema (Target PostgreSQL)
```sql
CREATE TABLE public.waitlist_status (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    description VARCHAR(255) NOT NULL
);

CREATE TABLE public.transplant_waitlist (
    waitlist_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID REFERENCES public.patient(patient_id),
    transplant_type VARCHAR(50) DEFAULT 'KIDNEY',
    listing_date DATE,
    active_status BOOLEAN DEFAULT FALSE,
    current_waitlist_status VARCHAR(50),
    blood_type VARCHAR(10),
    cpra NUMERIC,
    retransplant_candidate BOOLEAN DEFAULT FALSE,
    living_donor_candidate BOOLEAN DEFAULT FALSE,
    dialysis_start_date DATE,
    wait_time_days INT,
    cardiovascular_clearance_status VARCHAR(50),
    infectious_clearance_status VARCHAR(50),
    psychosocial_clearance_status VARCHAR(50),
    protocol_completion_percentage NUMERIC,
    transplant_readiness_score NUMERIC,
    temporary_inactivation_flag BOOLEAN DEFAULT FALSE,
    inactive_reason_id UUID,
    temporary_inactivation_date DATE,
    expected_reactivation_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.organ_offers (
    offer_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID REFERENCES public.patient(patient_id),
    donor_type VARCHAR(50),
    offer_datetime TIMESTAMPTZ,
    kdpi NUMERIC,
    acceptance_status VARCHAR(50),
    rejection_reason VARCHAR(255),
    crossmatch_result VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## 3. SQLAlchemy Models
```python
from sqlalchemy import Column, String, Boolean, Date, Numeric, ForeignKey, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid

class TransplantWaitlist(Base):
    __tablename__ = 'transplant_waitlist'
    waitlist_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey('patient.patient_id'))
    current_waitlist_status = Column(String)
    active_status = Column(Boolean, default=False)
    cpra = Column(Numeric)
    protocol_completion_percentage = Column(Numeric)
    # ...
```

## 4. Pydantic Schemas
```python
from pydantic import BaseModel
from typing import Optional
from datetime import date

class WaitlistCreate(BaseModel):
    patient_id: str
    current_waitlist_status: str
    blood_type: str
    cpra: Optional[float]

class WaitlistResponse(WaitlistCreate):
    waitlist_id: str
    active_status: bool
    protocol_completion_percentage: float
```

## 5. Readiness Engine
The readiness engine computes `protocol_completion_percentage` based on the validation of required clinical pathways (e.g., cardiovascular + infectious + psychosocial clearances). High-risk candidates or expired evaluations decrease this score securely automatically triggering re-evaluation alerts.

## 6. Immunology Workflows
Triggers mandatory PRA extraction from laboratory results and longitudinally updates `cpra`. Any increase in cPRA triggers an alert to the transplant immunologist to assess crossmatch viability dynamically.

## 7. Reminder Engine
Leverages T-30, T-15, and T-1 intervals for expiring clearances. Reminders are generated if a patient is an "active candidate" but their clearance (e.g., Cardiovascular) approaches 365 days since the last assessment.

## 8. n8n Workflows
N8N workflow templates are provisioned to listen to `waitlist_status` changes. When `temporary_inactivation_flag` is flipped to `True`, N8N creates a scheduled delay (e.g., 30 days) to ping the Transplant Coordinator for reassessment.

## 9. API Routes (Express Simulation)
- `GET /api/waitlist` - Retrieve candidate waitlist, filter by urgency, status, blood type.
- `GET /api/waitlist/analytics` - Waitlist KPIs (Median Wait Time, Clearance Adherence, Active vs Inactive ratio).
- `PATCH /api/waitlist/:id/status` - Update status and trigger N8N webhook.

## 10. Frontend Components
- `WaitlistDashboard`: A panel showing active/inactive lists.
- `CandidateCard`: Highlighting cPRA, Protocol Completion %, and overdue clearances.
- `ReadinessTimeline`: A progress bar indicating Transplant Readiness Score.

## 11. Analytics Layer
The dashboard tracks:
- Total active candidates.
- Sensitization prevalence (cPRA > 80%).
- Dropout rate and inactive candidate reasons.

## 12. Tests
Automated checks on status transitions (e.g., patient cannot be 'Active' if `cardiovascular_clearance_status` is 'Expired').

## 13. Deployment Configuration
Managed via consistent Docker environments simulating GCP Cloud Run deployments.

## 14. Documentation
Maintained in `docs/WAITLIST_MODULE.md` representing the schema constraints and readiness calculation principles.
