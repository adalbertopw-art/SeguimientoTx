# Laboratory and Longitudinal Monitoring Module

## 1. Architecture Overview
The Laboratory and Longitudinal Monitoring Module is the surveillance backbone of the transplant platform. It manages structured laboratory data, longitudinal time-series analysis, and transplant biomarker surveillance. While the ultimate architecture leverages FastAPI, PostgreSQL, and TimescaleDB, this reference implementation uses a full-stack Express + React/Vite + TypeScript architecture.

## 2. Database Schema (Target PostgreSQL)
```sql
CREATE TABLE public.laboratory_tests (
    laboratory_test_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loinc_code VARCHAR(50),
    test_name VARCHAR(100),
    category VARCHAR(50) -- RENAL, IMMUNOSUPPRESSION, INFECTIOUS, etc.
);

CREATE TABLE public.laboratory_results (
    lab_result_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID REFERENCES public.patient(patient_id),
    laboratory_test_id UUID REFERENCES public.laboratory_tests(laboratory_test_id),
    collection_datetime TIMESTAMPTZ NOT NULL,
    result_datetime TIMESTAMPTZ,
    numeric_result NUMERIC,
    text_result VARCHAR(255),
    qualitative_result VARCHAR(50),
    units VARCHAR(20),
    reference_range_low NUMERIC,
    reference_range_high NUMERIC,
    abnormal_flag BOOLEAN DEFAULT FALSE,
    critical_flag BOOLEAN DEFAULT FALSE,
    delta_change_percentage NUMERIC,
    result_status VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.laboratory_alerts (
    alert_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID REFERENCES public.patient(patient_id),
    lab_result_id UUID REFERENCES public.laboratory_results(lab_result_id),
    alert_type VARCHAR(50),
    alert_severity VARCHAR(50),
    alert_datetime TIMESTAMPTZ DEFAULT NOW(),
    acknowledged_status BOOLEAN DEFAULT FALSE,
    escalation_status BOOLEAN DEFAULT FALSE
);
```

## 3. TimescaleDB Strategy
`laboratory_results` acts as a hypertable partitioned primarily on `collection_datetime`, optimizing for time-series aggregation, slope calculations (e.g., eGFR decline over 6 months), and rolling averages (e.g., Tacrolimus intra-patient variability).

## 4. SQLAlchemy Models (Target FastAPI)
```python
from sqlalchemy import Column, String, Numeric, Boolean, ForeignKey, DateTime
from sqlalchemy.dialects.postgresql import UUID

class LaboratoryResult(Base):
    __tablename__ = 'laboratory_results'
    lab_result_id = Column(UUID(as_uuid=True), primary_key=True)
    patient_id = Column(UUID(as_uuid=True), ForeignKey('patient.patient_id'))
    collection_datetime = Column(DateTime(timezone=True))
    numeric_result = Column(Numeric)
    abnormal_flag = Column(Boolean)
```

## 5. Pydantic Schemas
```python
class LabResultCreate(BaseModel):
    patient_id: UUID
    loinc_code: str
    collection_datetime: datetime
    numeric_result: float
    units: str
```

## 6. Alert Engine
Flags critical lab trends:
- Cre > 25% increase from baseline
- Tacrolimus trough out of target (e.g., >10 ng/mL)
- BK/CMV PCR positivity
Generates a record in `laboratory_alerts`.

## 7. Trend Engine
Calculates standard deviation on Tacrolimus trough levels. Calculates Creatinine slope to predict graft dysfunction.

## 8. Reminder Workflows
Identifies overdue protocol labs based on `transplant_date` (e.g., 3-month post-transplant Tacrolimus monitoring). Triggers N8N if lab isn't present in `laboratory_results` near the deadline.

## 9. n8n Workflows
Webhooks listen to inserts into `laboratory_alerts` where `critical_flag=True`. Automatically dispatches high-priority WhatsApp messages to the designated nephrologist or transplant coordinator.

## 10. API Routes (Simulated in Express)
- `GET /api/patients/:id/labs` - Fetch longitudinal trend arrays.
- `GET /api/labs/alerts` - Fetch unacknowledged alerts across cohorts.
- `GET /api/labs/surveillance` - Fetch protocol adherence analytics.

## 11. Frontend Components
- `LabMonitoring.tsx`: Visualization dashboard mapped to `Recharts`.
- `AlertDashboard`: Prioritized list of unacknowledged high-severity labs.
- `ProtocolAdherencePanel`: Tracks missing surveillance items.

## 12. Analytics Layer
Visualizes Protocol Adherence %, Overdue Labs Rate, Tacrolimus Time In Therapeutic Range (TTR).

## 13. Tests
Ensures `is_abnormal` derived flags work correctly against age/sex specific ref ranges.

## 14. Deployment Configuration
Managed via consistent Docker environments simulating GCP Cloud Run deployments.

## 15. Documentation
Included within this `LAB_MONITORING_MODULE.md` representing time-series monitoring standards.
