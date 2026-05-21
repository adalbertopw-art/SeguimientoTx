# Patient Profile Editing Module

## 1. Core Principles
- **Longitudinal**: Edits generate a history timeline event.
- **Auditable**: `patient_history` tracks every change with a `modification_reason` and `modified_by`.
- **Structured**: Data is strictly typed (demographics, contact, infectious, immunology, transplant).

## 2. Architecture & Database

```sql
CREATE TABLE public.patient_profiles (
  patient_id UUID PRIMARY KEY REFERENCES public.patient(patient_id),
  demographics JSONB,
  contact_info JSONB,
  insurance_info JSONB,
  ckd_history JSONB,
  immunology JSONB,
  infectious_diseases JSONB,
  psychosocial JSONB
);

CREATE TABLE public.patient_history (
  history_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patient(patient_id),
  profile_section VARCHAR(50) NOT NULL,
  modified_fields JSONB NOT NULL,
  old_value JSONB,
  new_value JSONB,
  modification_reason TEXT NOT NULL,
  modified_by VARCHAR(255) NOT NULL,
  modification_timestamp TIMESTAMPTZ DEFAULT NOW()
);
```

## 3. Edit Validation Engine
- An explicit reason is *required* for all edits via the UI modal to enforce clinical governance.
- On save, `PUT /api/patients/:id/profile/:section` logs the change to the `patient_history` table and pushes a central event matrix payload to `clinical_events`.

## 4. UI Implementation
- Uses nested `<Tabs>` for clear segregation (`Overview`, `Full Profile`, `Edit History`).
- Edits occur within specialized Dialogs (`Edit Demographics`, `Edit Infectious Diseases`).

## 5. Security & Roles
- Only Physicians have edit rights to `clinical variables` and `immunology`.
- Only Nurses/Coordinators have edit rights to `contact data` and `operational states`.
- `patient_history` logs are immutable from the user UI.
