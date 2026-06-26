# Longitudinal Transplant Clinical Platform - Architecture & Integration Guide

## 1. Overview and Objectives
The Longitudinal Transplant Clinical Platform is designed as a production-grade clinical software artifact tailored for nephrology and transplant workflows. It aligns with KDIGO guidelines, AST recommendations, ERA standards, and standard healthcare interoperability protocols (HL7 FHIR, OMOP). 

The platform supports the entire continuum of care for transplant patients, including:
- Pre-transplant evaluation and candidacy
- Waiting list management
- Post-transplant care and follow-up
- Laboratory monitoring and alerting
- Nursing and operational coordination

## 2. Technology Stack
The application currently implements the frontend layer of a modern full-stack enterprise architecture:
- **Core Framework**: React 18+ with Vite
- **Language**: TypeScript (Strict typing for clinical safety)
- **Styling**: Tailwind CSS (Utility-first, responsive, accessible)
- **UI Components**: Radix UI primitives wrapped with shadcn/ui
- **Data Visualization**: Recharts (Longitudinal tracking and clinical KPIs)
- **Calendar Handling**: `react-big-calendar` and `date-fns` for scheduling and temporal tracking
- **Icons**: Lucide React

*Note: In its final form, the platform is intended to connect to a FastAPI/Python backend backed by PostgreSQL/TimescaleDB.*

## 3. Architecture Principles
- **Longitudinal & Event-Driven**: Every clinical interaction (appointment, lab result, status change) is modeled as an immutable *event* preserving patient identity, timestamp, and audit metadata.
- **Guideline-Driven UI**: Forms, cohorts, and dashboards incorporate clinical logic (e.g., KDIGO alerts) to minimize cognitive load on healthcare providers.
- **Structured Data**: Free text is minimized in favor of strict, coded taxonomies (ICD, LOINC representations conceptually) to ensure analytics-ready data.
- **Micro-Frontend Ready**: The component structure is decoupled enough to be exported as a monolithic SPA or embedded into larger ecosystems securely.

## 4. Directory Structure
```text
.
├── src/
│   ├── components/         # Core feature modules (Appointments, PatientsList, etc.)
│   │   ├── ui/             # Reusable atomic UI components (shadcn/ui)
│   ├── context/            # React Contexts for global state (e.g., Theme, Auth, Language)
│   ├── data/               # Mock data, constants, and clinical baseline datasets
│   ├── lib/                # Utility functions, formatters, and Tailwind helpers
│   ├── App.tsx             # Main router and layout orchestrator
│   └── main.tsx            # Vite entry point
├── public/                 # Static assets
└── package.json            # Dependencies and scripts
```

## 5. Core Modules
- **Appointments (`Appointments.tsx`)**: An advanced scheduling interface supporting multiple views (Month, Week, Day, Basic Week). It manages statuses, provider assignments, drag-and-drop rescheduling, and conceptual automated reminders (e.g., WhatsApp).
- **Patients List (`PatientsList.tsx`)**: The central registry. It processes complex onboarding forms for candidates, handles multi-phase tracking (Evaluation, Active, Transplanted), and supports cohort filtering.
- **Patient Detail (`PatientDetail.tsx`)**: A comprehensive longitudinal view of a single patient, summarizing demographics, clinical phases, active diagnoses, medications, and procedure history.
- **Laboratory Monitoring (`LabMonitoring.tsx`)**: A specialized module that tracks longitudinal lab results (Creatinine, Tacrolimus, etc.), plotting them on charts and automatically raising flags based on guideline thresholds (e.g., acute kidney injury tracking).
- **Pre-Transplant Study (`PreTransplantStudy.tsx`)**: A structured checklist workflow orchestrating the myriad of clearances (cardiology, dental, social work) required before a patient can be activated on the waitlist.

## 6. Integration Guide: Adding to a Larger Enterprise System

### 6.1 Backend Integration (API Layer)
Currently, the application relies on client-side state/mock data. To integrate with your enterprise Backend (e.g., Python/FastAPI, Java Spring Boot):
1. **API Client**: Implement an API client (using `axios` or native `fetch`) under `src/services/`.
2. **FHIR Alignment**: Map the application's internal TypeScript interfaces (e.g., `Patient`, `Appointment`) to your backend's FHIR resources (`Patient`, `Encounter`, `Observation`).
3. **Data Fetching**: Replace synchronous state loading with asynchronous fetch hooks (e.g., using `React Query` or `SWR`). 

*Example:*
```typescript
// src/services/patientService.ts
export const getPatients = async () => {
    const response = await api.get('/fhir/Patient');
    return mapFhirToInternalModel(response.data);
};
```

### 6.2 Authentication and Authorization
1. **SSO/OIDC**: Integrate standard OAuth2 / OpenID Connect (e.g., Keycloak, Auth0, Google Workspace) wrapping the `App.tsx` or `main.tsx` within an Auth Provider.
2. **RBAC**: Inject Role-Based Access Control metadata via standard JWT tokens. Use these claims to selectively render UI components (e.g., restricting `Settings` or `Delete` actions to Admin or Head Nephrologist roles).

### 6.3 Embedding as a Micro-Frontend or Iframe
If this application needs to live inside an existing Hospital Information System (HIS) or Electronic Health Record (EHR) system (like Epic, Cerner, or a custom portal):

- **Iframe Integration**: Deploy this app on a dedicated subdomain (e.g., `transplant.hospital.com`). Embed it via `<iframe>` in the host application. Use `window.postMessage` to securely pass context (like the currently active `patientId` or `userId`) from the host EHR to this React app to deep-link directly to a specific patient's transplant timeline.
- **Web Components**: Bundle specific core views (like the `LabMonitoring` charts) as standard Web Components using Vite's library mode, allowing them to be imported natively into Angular or Vue applications.

### 6.4 Shared State & Event Bus
When running alongside other modules:
- Use a pub/sub mechanism if embedded in the same DOM.
- Treat this specific React application as the "Transplant Domain" bounded context. Only synchronize critical cross-domain elements (like patient demographics updates) via standard REST/GraphQL event webhooks directed at your backend.

## 7. Deployment Guidelines
For enterprise production environments:
1. **Containerization**: Use a multi-stage `Dockerfile`. Phase 1 uses Node to run `npm run build`. Phase 2 uses an Nginx Alpine image to serve the static files in the `dist/` directory.
2. **Environment Variables**: Configure all enterprise endpoints (API URLs, Authentication Authorities) via environment variables dynamically injected at runtime to keep the build artifact environment-agnostic.
3. **CI/CD**: Integrate with GitHub Actions or GitLab CI to run ESLint, TypeScript compilation validations, and unit tests before building the production image.
