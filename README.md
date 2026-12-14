# 🤖 AI Test Automation Agent

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-38B2AC?style=flat-square&logo=tailwind-css)](https://tailwindcss.com/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?style=flat-square)](https://orm.drizzle.team/)
[![Neon Database](https://img.shields.io/badge/Neon_Postgres-Serverless-00E599?style=flat-square&logo=postgresql)](https://neon.tech/)
[![Groq AI](https://img.shields.io/badge/Groq_AI-Llama_3-F05032?style=flat-square)](https://groq.com/)
[![Browserbase](https://img.shields.io/badge/Browserbase-Cloud_Browser-7C3AED?style=flat-square)](https://www.browserbase.com/)

**AI Test Automation Agent** is an end-to-end, AI-powered web application that automates software testing. It connects directly to your GitHub repositories, parses repository structures and source code files, uses Large Language Models (Groq / Llama 3) to generate intelligent test cases, and executes automated browser actions using cloud-hosted Playwright sessions on **Browserbase**.

---

## 📑 Table of Contents

- [Overview & Architecture](#-overview--architecture)
- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [Application Workflow](#-application-workflow)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Environment Configuration](#environment-configuration)
  - [Database Setup](#database-setup)
  - [Running Locally](#running-locally)
- [Directory Structure](#-directory-structure)
- [API Routes Reference](#-api-routes-reference)
- [NPM Scripts](#-npm-scripts)

---

## 📌 Overview & Architecture

Manual QA and end-to-end test script maintenance are time-consuming and prone to human error. **AI Test Automation Agent** solves this by providing a unified workflow:

1. **GitHub Synchronization**: OAuth integration connects to public and private user repositories, reading file trees, routes, and component structures.
2. **AI Codebase Analysis**: Leverages Groq's high-speed inference engine (Llama 3) to inspect application structure, API endpoints, user flows, and forms to craft comprehensive test suites.
3. **Cloud Browser Execution**: Converts test instructions into real-time executable Playwright scripts running in headless cloud browsers via **Browserbase**.
4. **Real-time Reporting**: Captures execution statuses (`PASSED`, `FAILED`), failure diagnostics, logs, and pass rates.

---

## ✨ Key Features

- 🐙 **GitHub Integration**: Connect GitHub via OAuth to browse and select repositories for automated testing.
- 🧠 **Autonomous Test Case Generation**: Automatically generates structured test scenarios (Title, Description, Target Route, Expected Result, Priority).
- 🌐 **Cloud Browser Automation**: Runs browser test suites on Browserbase using `playwright-core` without requiring local browser binaries.
- ⚙️ **Project Configuration**: Set custom Target Domains (e.g., `https://your-app.com`) and Global Test Instructions (e.g., setup steps, auth credentials).
- 📊 **Status Dashboard**: Live metrics for Total Tests, Passed Count, Failed Count, and Pass Rate percentage per repository.
- 🛠️ **Fine-Grained Test Controls**: Edit test cases on the fly, adjust routes, re-generate AI scripts, or manually re-run specific tests.
- 🔒 **Authentication & SaaS Security**: Powered by **Clerk** for seamless user management and session control.
- 💳 **Credit & Subscription Management**: Integrated with **Stripe** payments and webhooks for credit-based usage tracking.

---

## 🛠️ Tech Stack

### Frontend & Framework
- **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
- **UI Library**: [React 19](https://react.dev/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/), Lucide Icons
- **UI Components**: Radix UI (Dialog, Accordion, Checkbox, Slot)

### Backend & Database
- **Language**: TypeScript 5.6
- **Database**: [Neon](https://neon.tech/) (Serverless PostgreSQL)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/) & Drizzle Kit

### AI & Automation
- **AI Engine**: [Groq SDK](https://groq.com/) (Llama 3 models)
- **Cloud Browser Runner**: [Browserbase SDK](https://www.browserbase.com/)
- **Automation Driver**: `playwright-core`

### Authentication & Payments
- **Authentication**: [Clerk](https://clerk.com/)
- **Payments**: [Stripe](https://stripe.com/) & Webhooks

---

## 🔄 Application Workflow

```mermaid
flowchart TD
    A[User Log In via Clerk] --> B[Connect GitHub Account]
    B --> C[Select Repository & Set Target Domain]
    C --> D[Trigger AI Test Generation]
    D --> E[Fetch Repo Structure & Code via GitHub API]
    E --> F[Groq AI Analyzes Code & Generates Test Cases]
    F --> G[Save Test Cases to Neon DB via Drizzle ORM]
    G --> H[Run Test Suite]
    H --> I[Groq AI Generates Executable Playwright Code]
    I --> J[Execute Remote Browser Session on Browserbase]
    J --> K[Update Execution Results & Dashboard Metrics]
```

---

## 🚀 Getting Started

### Prerequisites

Ensure you have the following installed locally:
- **Node.js**: `v18.x` or higher
- **npm** or **yarn** or **pnpm**
- **Git**

Accounts required:
- [Clerk](https://clerk.com/) (Auth)
- [Neon DB](https://neon.tech/) (Database)
- [Groq AI](https://groq.com/) (API Key)
- [Browserbase](https://www.browserbase.com/) (API Key & Project ID)
- [GitHub Developer Settings](https://github.com/settings/developers) (OAuth App)
- [Stripe Account](https://stripe.com/) (Payments)

---

### Environment Configuration

Create a `.env` file in the root directory:

```env
# App Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Neon Serverless Postgres (Drizzle ORM)
DATABASE_URL=postgresql://user:password@ep-cool-mountain.aws.neon.tech/ai-testing-automation-agent?sslmode=require

# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up

# GitHub OAuth Integration
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
GITHUB_REDIRECT_URI=http://localhost:3000/api/github/callback

# Groq AI SDK
GROQ_API_KEY=gsk_...

# Browserbase Cloud Automation
BROWSERBASE_PROJECT_ID=your_browserbase_project_id
BROWSERBASE_API_KEY=bb_live_...

# Stripe Payments
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

---

### Database Setup

Initialize and push database schemas to your Neon Postgres database using Drizzle Kit:

```bash
# Push schema directly to database
npm run db:push

# Generate Drizzle migration files
npm run db:generate

# Open Drizzle Studio UI to view database tables
npm run db:studio
```

---

### Running Locally

Install project dependencies and start the development server:

```bash
# Install dependencies
npm install

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser to access the application.

---

## 📁 Directory Structure

```
ai-test-automation-agent/
├── app/
│   ├── api/
│   │   ├── checkout/         # Stripe checkout sessions
│   │   ├── generate-test-case/# AI test generation endpoint
│   │   ├── github/           # GitHub OAuth & repository APIs
│   │   ├── test-cases/       # CRUD & execution endpoints
│   │   ├── user-repo/        # Repository settings & mapping
│   │   ├── users/            # User profile endpoints
│   │   └── webhooks/         # Stripe webhook listener
│   ├── sign-in/              # Clerk sign in page
│   ├── sign-up/              # Clerk sign up page
│   ├── workspace/            # Main testing workspace page
│   ├── globals.css           # Global Tailwind CSS styles
│   ├── layout.tsx            # Root layout wrapper
│   └── page.tsx              # Landing page
├── components/
│   ├── custom/               # Application-specific UI components
│   │   ├── EmptyWorkspace.tsx
│   │   ├── RepoDialog.tsx
│   │   ├── RepoSettings.tsx
│   │   ├── TestCaseList.tsx
│   │   ├── TestCaseSettingDialog.tsx
│   │   ├── UserRepoList.tsx
│   │   └── WorkspaceBody.tsx
│   └── ui/                   # Shared Shadcn UI base primitives
├── db/
│   ├── index.ts              # Neon DB connection driver
│   └── schema.ts             # Drizzle ORM schema definitions
├── lib/
│   ├── groq.ts               # Groq SDK client instance
│   └── utils.ts              # Helper functions & classnames utility
├── public/                   # Static assets & icons
├── drizzle.config.ts         # Drizzle Kit configuration
├── next.config.ts            # Next.js configuration
├── package.json              # Project manifest
└── README.md                 # Project documentation
```

---

## ⚡ API Routes Reference

| Method | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/api/github` | Initiates GitHub OAuth authentication flow |
| `GET` | `/api/github/callback` | Handles OAuth redirect and exchanges code for access token |
| `GET` | `/api/github/repos` | Fetches available repositories for authenticated user |
| `POST` | `/api/user-repo` | Saves selected GitHub repository to user workspace |
| `POST` | `/api/user-repo/settings` | Updates target domain and global test instructions |
| `POST` | `/api/generate-test-case` | Analyzes repo codebase and generates AI test cases |
| `GET` | `/api/test-cases` | Fetches saved test cases for a specific repository |
| `POST` | `/api/test-cases/settings` | Updates title, route, description, or expected result |
| `POST` | `/api/test-cases/run` | Generates Playwright script & runs execution on Browserbase |
| `POST` | `/api/checkout` | Creates Stripe subscription checkout session |
| `POST` | `/api/webhooks/stripe` | Processes Stripe payment webhooks and updates credits |

---

## 📜 NPM Scripts

- `npm run dev`: Starts Next.js development server with hot-reload.
- `npm run build`: Compiles production build.
- `npm run start`: Starts production server.
- `npm run lint`: Runs ESLint checks.
- `npm run db:push`: Pushes schema changes directly to Neon Postgres.
- `npm run db:generate`: Generates SQL migrations from Drizzle schemas.
- `npm run db:studio`: Launches Drizzle Studio interface on `localhost`.

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the issues tab if you would like to contribute.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
