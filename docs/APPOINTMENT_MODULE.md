# Appointment Management Module

## 1. Architecture Overview
The Appointment Management Module orchestrates multidisciplinary scheduling, longitudinal follow-up, reminders, and nursing operational workflows. While the target architecture specifies FastAPI, PostgreSQL, and SQLAlchemy, this reference implementation utilizes a full-stack Express + React/Vite + TypeScript environment to simulate the backend.

## 2. Database Schema (Target PostgreSQL)
```sql
CREATE TABLE public.providers (
    provider_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    specialty VARCHAR(100)
);

CREATE TABLE public.appointments (
    appointment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID REFERENCES public.patient(patient_id),
    provider_id UUID REFERENCES public.providers(provider_id),
    appointment_datetime TIMESTAMPTZ NOT NULL,
    appointment_end_datetime TIMESTAMPTZ,
    duration_minutes INT,
    appointment_type VARCHAR(50), -- nephrology, transplant surgery, infectious disease, etc.
    appointment_status VARCHAR(50), -- scheduled, confirmed, cancelled, no-show, completed
    modality VARCHAR(50), -- in-person, telemedicine
    visit_reason VARCHAR(255),
    transplant_phase VARCHAR(50),
    confirmation_status BOOLEAN DEFAULT FALSE,
    reminder_status VARCHAR(50),
    no_show_flag BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.reminder_logs (
    log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID REFERENCES public.appointments(appointment_id),
    notification_channel VARCHAR(50), -- WhatsApp, SMS, Email
    send_status VARCHAR(50),
    delivery_timestamp TIMESTAMPTZ,
    retry_count INT DEFAULT 0
);
```

## 3. SQLAlchemy Models & Pydantic Schemas (Target FastAPI)
*Documented for handover to the Python backend team.*
```python
class Appointment(Base):
    __tablename__ = 'appointments'
    appointment_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey('patient.patient_id'))
    provider_id = Column(UUID(as_uuid=True), ForeignKey('providers.provider_id'))
    appointment_datetime = Column(DateTime(timezone=True))
    appointment_type = Column(String)
    appointment_status = Column(String)
    no_show_flag = Column(Boolean, default=False)
    # ...

class AppointmentCreate(BaseModel):
    patient_id: UUID
    provider_id: UUID
    appointment_datetime: datetime
    appointment_type: str
    modality: str
```

## 4. Scheduling & Reminder Engine (n8n Integration)
- **Guideline-Driven Scheduling**: Translates KDIGO/AST follow-up guidelines (e.g., month 1, month 3, month 6 post-transplant) into suggested appointments.
- **n8n Reminders Workflow**: 
  - Triggers at T-7 days, T-48 hours, T-24 hours. 
  - Routes payload to Twilio (WhatsApp/SMS) or SendGrid (Email).
  - Logs status back to `reminder_logs` table via REST API webhook.
- **No-Show Escalation**: If `no_show_flag` becomes true, n8n triggers an escalation task to the transplant coordinator and social work.

## 5. API Routes (Simulated in Express)
- `GET /api/appointments` - List appointments with filters (date range, status, patient, provider).
- `POST /api/appointments` - Schedule new appointment.
- `PATCH /api/appointments/:id` - Reschedule, cancel, or mark no-show.
- `GET /api/appointments/analytics` - Retrieve KPIs (no-show rate, overdue follow-ups).

## 6. Frontend Components
- `Appointments`: The operational coordination panel including Tabs for Calendar, List, Reminders, and No-Shows.
- `CalendarView`: Visual scheduling.
- `ProviderAgenda`: Day/Week views for specific providers.
- `NoShowDashboard`: Operational analytics.

## 7. FHIR Compatibility
Appointments map to the FHIR `Appointment` resource:
```json
{
  "resourceType": "Appointment",
  "status": "booked",
  "appointmentType": { "coding": [{ "code": "FOLLOWUP", "display": "Followup Visit" }] },
  "start": "2026-05-20T09:00:00Z",
  "end": "2026-05-20T09:30:00Z",
  "participant": [
    { "actor": { "reference": "Patient/JD-8902" }, "status": "accepted" },
    { "actor": { "reference": "Practitioner/PROV-1" }, "status": "accepted" }
  ]
}
```
