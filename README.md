# FindBack AI — AI-Powered Lost & Found Platform

FindBack AI is a full-stack, responsive Lost & Found web application built with **React, Vite, Tailwind CSS, Node.js, Express, Firebase (Auth, Firestore, Storage), Google Gemini AI, and Google Cloud Run**.

---

## Key Features

- **Secure Authentication (Firebase Auth)**: Email & password registration, email verification, password reset, remember-session persistence, and protected routes.
- **Camera Capture & Image Upload**: On-demand `MediaDevices` camera access (never requested on page load, microphone never requested), gallery upload, client-side image compression, upload progress, and Firebase Storage persistence.
- **Gemini AI Object Identification**: Analyzes uploaded/captured item photos on the backend (`@google/genai`) to suggest item name, category, primary color, clearly visible brand/model, and visible characteristics, with user confirmation before submission.
- **Weighted AI Matching Engine (0–100)**: Pre-filters by category, date, and geographic proximity, then computes a weighted similarity score across visual, semantic, attribute, category, location, and date signals—labeling matches as *High Potential Match*, *Possible Match*, or *Low Similarity* while preventing duplicate match records.
- **Private Ownership Verification**: Generates targeted verification questions, limits attempts (max 3), keeps private answers hidden from public listings, and supports finder review or administrator dispute escalation.
- **In-App Notifications & Safe Recovery Workflow**: Real-time unread notification badges, safe public handover scheduling, and dual-party confirmation before marking items as *Returned*.
- **Role-Based Admin Dashboard**: Backend-verified admin privileges, report moderation, dispute resolution, and `adminAuditLogs`.

---

## Project Structure

```text
├── client/                 # React + Vite + TypeScript + Tailwind CSS frontend
│   ├── src/
│   │   ├── components/     # Layout, CameraCaptureUpload, ReportForm, ProtectedRoute, Badges
│   │   ├── config/         # Firebase Web SDK initialization
│   │   ├── context/        # AuthContext (session, email verification, profile)
│   │   ├── pages/          # Landing, Auth, Dashboard, Report, Search, Matches, Verification, Admin
│   │   ├── services/       # Authenticated API client
│   │   └── tests/          # Vitest + React Testing Library unit tests
├── server/                 # Node.js + Express + TypeScript REST API
│   ├── src/
│   │   ├── config/         # Environment & Firebase Admin SDK
│   │   ├── middleware/     # Firebase ID token verification, Admin RBAC, Rate Limiters, Error Handler
│   │   ├── routes/         # /api/users, /api/reports, /api/ai, /api/matches, /api/verifications, /api/notifications, /api/recoveries, /api/admin
│   │   ├── services/       # Gemini AI service, Weighted Matching Engine, Notification service
│   │   └── tests/          # Vitest + Supertest unit & integration tests
├── firebase/
│   ├── firestore.rules     # Restrictive Firestore Security Rules
│   ├── firestore.indexes.json
│   └── storage.rules       # Firebase Storage image type & size rules
├── Dockerfile              # Multi-stage production build for Google Cloud Run
├── .env.example            # Environment variable template
└── package.json            # Root scripts
```

---

## Local Setup

### 1. Configure Environment Variables

Copy `.env.example` values into:
- `server/.env` (Firebase Admin credentials + `GEMINI_API_KEY`)
- `client/.env` (Firebase Web SDK `VITE_FIREBASE_*` keys)

> Never commit `.env` files or service account JSON files to Git.

### 2. Install Dependencies

```bash
npm --prefix server install
npm --prefix client install
```

### 3. Run Locally

In two terminals:

```bash
# Terminal 1: Start Express API (port 8080)
npm run dev:server

# Terminal 2: Start Vite React app (port 5173)
npm run dev:client
```

### 4. Run Tests & Production Build

```bash
npm --prefix server test
npm --prefix client test
npm run build
```

---

## Firebase Security Rules Deployment

Deploy the rules and indexes in `firebase/` to your Firebase project:

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

To grant administrator privileges to a specific user, set `role: "admin"` on their `users/{uid}` document in Firestore (or via Firebase Admin custom claims).

---

## Google Cloud Run Deployment

The root `Dockerfile` builds both the React frontend and Express backend into a single production container listening on `process.env.PORT` (default `8080`):

```bash
gcloud run deploy findback-ai \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,CORS_ORIGIN=https://your-service-url.run.app \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest,FIREBASE_PRIVATE_KEY=firebase-private-key:latest
```
