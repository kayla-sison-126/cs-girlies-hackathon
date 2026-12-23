
# Goat Together! 🐐

A gamified, AI-powered accountability application that helps friends build healthier habits, accomplish shared goals, and care for a virtual pet together.

Originally developed during the CS Girlies Annual Hackathon 2026, Goat Together! was subsequently extended with AI-powered goal planning, secure backend transactions, and cross-platform improvements.

## Features

### Social Accountability
- Connect with friends using unique pairing codes.
- Create individual and shared goals.
- Complete goals through self-check-off or peer-reviewed photo submissions.
- Approve, decline, and resubmit photo proofs.
- Earn coins and maintain daily streaks.
- Purchase accessories and customize a shared virtual goat.

### AI-Powered Productivity
- **AI Goal Planner:** Uses Google Gemini to break larger ambitions into smaller, actionable goals.
- **Adaptive Goal Planning:** Incorporates progress metrics and time constraints to personalize goal suggestions.
- **Weekly Insights:** Combines PostgreSQL-generated progress statistics with AI-generated recaps and actionable feedback.
- **Batch Goal Creation:** Allows users to review and save multiple AI-generated suggestions.

### Backend Engineering & Security
- Supabase authentication and PostgreSQL Row Level Security.
- Server-side authorization for goal completion and photo verification.
- Private photo storage with signed URLs and restricted access policies.
- Atomic reward distribution and duplicate completion protection.
- Transactional shop purchases with PostgreSQL row-level locking.
- Server-side inventory ownership and balance validation.
- Persistent AI rate limiting with advisory locks and rolling usage limits.
- Version-controlled database migrations for reproducible local development.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React Native, Expo SDK 58, TypeScript, Expo Router |
| Backend | Supabase, Edge Functions, Deno |
| Database | PostgreSQL, SQL, PL/pgSQL |
| Authentication | Supabase Auth |
| Storage | Supabase Storage, Signed URLs |
| Artificial Intelligence | Google Gemini API |
| Design | Figma, Custom Illustrations, React Native SVG |
| Development | Git, GitHub, Docker, Supabase CLI |

## Architecture

```mermaid
flowchart TD
    A[Expo Web and Mobile App] --> B[Supabase Auth]
    A --> C[PostgreSQL RPCs]
    A --> D[Private Photo Storage]
    A --> E[Edge Functions]

    C --> F[(PostgreSQL)]
    E --> G[Persistent Rate Limiter]
    G --> F
    E --> H[Google Gemini API]
    F --> E
```

Sensitive operations such as reward distribution, purchases, and access authorization are enforced on the backend rather than relying solely on frontend validation.

AI requests are authenticated, rate-limited, and processed through Supabase Edge Functions. API credentials are stored server-side.

## AI Request Limits

| Feature | Cooldown | Hourly Limit |
|---|---:|---:|
| Goal Planner | 10 seconds | 5 requests |
| Weekly Insights | 15 seconds | 3 requests |

- Combined daily limit: 20 requests per user.
- Application-wide daily limit: 60 requests.

These configurable application-level limits help control API consumption.

## Repository Structure

```text
cs-girlies-hackathon/
├── frontend/
│   ├── app/                 # Expo Router screens
│   ├── components/          # Reusable UI and AI components
│   ├── lib/                 # Backend integration and application logic
│   └── assets/              # Custom artwork and fonts
├── supabase/
│   ├── functions/
│   │   ├── generate-goals/
│   │   ├── weekly-insights/
│   │   └── _shared/
│   ├── migrations/          # Version-controlled database changes
│   └── seed.sql
├── docs/
│   └── hackathon-submission.md
└── README.md
```

## Getting Started

### Prerequisites

- Node.js and npm
- Docker Desktop
- Supabase CLI
- Expo Go or a compatible mobile development environment
- Google Gemini API key for AI features

### 1. Clone the repository

```bash
git clone https://github.com/kayla-sison-126/cs-girlies-hackathon.git
cd cs-girlies-hackathon
git switch development
```

### 2. Start the local backend

```bash
supabase start
supabase migration up
supabase status
```

### 3. Configure frontend environment variables

Create `frontend/.env.local`:

```env
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-local-publishable-key
```

When testing on a physical phone, replace localhost with your computer's local network IP address.

### 4. Configure AI environment variables

Create `supabase/functions/.env.local`:

```env
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.1-flash-lite
```

Never commit environment files containing credentials.

### 5. Start Edge Functions

```bash
supabase functions serve --env-file supabase/functions/.env.local
```

### 6. Start the frontend

In another terminal:

```bash
cd frontend
npm ci
npx expo start
```

Scan the QR code to run on a compatible mobile device or press `w` to open the web application.

### TypeScript Validation

```bash
cd frontend
npx tsc --noEmit
```

## Project Evolution

### Original Hackathon Project — 2026

Built collaboratively by Kayla Sison and Parineet Sond during the CS Girlies Annual Hackathon under the Technology for Wellness theme.

The original submission focused on social accountability, gamification, peer-reviewed goals, and shared pet progression.

[View the original hackathon submission and AI usage report](docs/hackathon-submission.md).

### Post-Hackathon Engineering Upgrade — December 2026

Led by Parineet Sond, the subsequent development phase focused on extending the existing application through:

- AI integration and adaptive goal planning.
- Database migrations and reproducible development environments.
- Secure API design and backend authorization.
- Transactional integrity and concurrency control.
- Private photo storage and API rate limiting.
- Expo SDK modernization and cross-platform compatibility.
- Functional testing, debugging, and application maintenance.

The original hackathon version is preserved under the `pre-ai-upgrade` Git tag.

## Contributors

### Kayla Sison
Original hackathon frontend development, UI/UX design, Figma designs, and custom illustrations.

### Parineet Sond
Original hackathon backend development and database management, followed by post-hackathon AI integration, full-stack enhancements, backend security, and application modernization.

We met through the Women in Computer Science (WiCS) Mentorship Program at the University of Illinois Chicago, where Kayla mentored Parineet before we teamed up to build Goat Together!

## Project Status

The upgraded application has been developed and functionally tested in a local Supabase environment on web and iOS. It is a portfolio-stage application and is not currently a production deployment of the upgraded backend.

## Future Improvements

- Group accountability goals
- Push notifications and reminders
- Calendar-based goal tracking
- Expanded pet customization and progression
- Automated integration and security testing
- Production deployment
