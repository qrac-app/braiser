# braiser

An AI-powered recipe companion that helps you collect, refine, and reinvent recipes.

## Overview

braiser is designed to be your intelligent cooking assistant, providing tools to manage recipes, experiment with variations, and discover new culinary possibilities through AI-powered suggestions and refinements.

## Tech Stack

### TanStack Start

[TanStack Start](https://tanstack.com/start) is a full-stack React framework that provides server-side rendering, routing, and data fetching capabilities. This project uses TanStack Start as the foundation for the web application.

#### TanStack Router

[TanStack Router](https://tanstack.com/router) handles all routing in the application. Routes are defined using file-based routing in the `src/routes/` directory. The router is configured in `src/router.tsx` and integrates with React Query via `routerWithQueryClient` to provide data fetching capabilities alongside routing.

Key features used:

- File-based route definitions
- Route preloading for better performance
- Scroll restoration
- Error boundaries for route-level error handling

#### TanStack Form

[TanStack Form](https://tanstack.com/form) is used for form management throughout the application. It provides type-safe form handling with built-in validation. Forms like the recipe creation dialog (`src/components/recipes/create-recipe-dialog.tsx`) and authentication forms use TanStack Form for field management, validation, and submission handling.

### Convex

[Convex](https://www.convex.dev/) is a Backend-as-a-Service platform that provides real-time data synchronization, serverless functions, and database capabilities. The Convex backend handles all data persistence, queries, mutations, and real-time updates.

#### Convex Agent Component

The project uses the [Convex Agent component](https://docs.convex.dev/ai/agents) for AI-powered features. The agent component is configured in `convex/convex.config.ts` using `app.use(agent)`. Agent instances are created in `convex/chat.ts` (for general chat) and `convex/recipeAgent/agent.ts` (for recipe-specific AI assistance).

The agent component provides:

- Thread-based conversations
- Tool calling capabilities
- Streaming responses
- Message persistence

#### Recipe Agent Approach

The recipe agent (`convex/recipeAgent/agent.ts`) uses a structured approach to handle user requests:

1. **Prompt Classification**: Every user message is first classified using `classifyPromptTool` to determine the request type:
   - `UNRELATED`: Not recipe-related, agent politely declines
   - `PROVIDE_PROPOSAL`: User wants a recipe or recipe changes (creates proposals)
   - `PROVIDE_FEEDBACK`: User is exploring or asking questions (conversational response)

2. **Goal State Checking**: After classification, the agent uses goal state checking tools:
   - `checkProposalGoalStateTool`: Verifies if a recipe has a title, description, and proposals
   - `checkFeedbackGoalStateTool`: Verifies if the user's question has been addressed

3. **Looping Mechanism**: The agent loops through tool calls until the goal state is achieved:
   - Checks the `canRespond` field in the goal state result
   - If `canRespond: false`, calls the tool specified in `nextAction`
   - Repeats goal state check after each tool call
   - Only responds to the user when `canRespond: true`

This approach ensures the agent completes all necessary steps (creating proposals, updating titles, etc.) before responding to the user.

pnpm#### BetterAuth

[BetterAuth](https://www.better-auth.com/) is used for authentication, integrated with Convex via `@convex-dev/better-auth`. It provides email/password authentication with session management.

**Configuration**:

- Configured in `convex/convex.config.ts` using `app.use(betterAuth)`
- Auth setup in `convex/auth.ts` with email/password provider
- Client-side auth client in `src/lib/auth-client.ts`
- Server-side auth setup in `src/lib/auth-server.ts`
- Auth API route handler in `src/routes/api/auth/$.ts`

**Features**:

- Email/password authentication (email verification disabled for simplicity)
- Email whitelist validation (configured via `ALLOWED_EMAILS` environment variable)
  - Set `DISABLE_EMAIL_RESTRICTION=true` to allow all email addresses (makes `ALLOWED_EMAILS` optional)
- Admin plugin for user management
- Convex integration for storing auth data in Convex database
- First user automatically assigned admin role

The `ConvexBetterAuthProvider` wraps the application in `src/routes/__root.tsx` to provide authentication context throughout the app.

### Firecrawl

[Firecrawl](https://docs.firecrawl.dev) is used for web scraping to extract recipe content from websites. The recipe agent uses Firecrawl in two tools:

- `scrapeUrlTool`: Scrapes a URL and returns markdown content for research purposes
- `createRecipeFromUrlTool`: Scrapes a recipe URL, extracts recipe data, and automatically creates proposals

Both tools are implemented in `convex/recipeAgent/tools.ts`. Firecrawl converts web pages to markdown format, which is then parsed by the AI agent to extract recipe information like ingredients, steps, and metadata.

### Cloudflare R2

[Cloudflare R2](https://developers.cloudflare.com/r2/) is an S3-compatible object storage service used for storing recipe photos. The implementation uses the AWS SDK S3 client for R2 compatibility.

**Backend** (`convex/r2.ts`):

- Generates presigned URLs for uploading images (valid for 1 hour)
- Generates presigned URLs for downloading/viewing images
- Handles image deletion

**Frontend** (`src/lib/r2-upload.ts`):

- Handles client-side file uploads using presigned URLs
- Provides upload progress tracking
- Manages upload errors and retries

Images are stored with the path structure: `recipes/{recipeId}/{imageId}/{filename}`

### Autumn

[Autumn](https://useautumn.com/docs) is used for subscription and feature management. It handles free and pro plan feature gating, usage tracking, and subscription billing.

**Configuration**:

- Initialized in `convex/autumn.ts` with user identification
- Wrapped in `src/components/autumn-wrapper.tsx` to provide React context

**Usage**:

- Feature access checks (e.g., AI chat limits in `convex/recipeAgent/utils.ts`)
- Usage tracking for quota enforcement
- Subscription management and billing portal integration

The application demonstrates free and pro plan differences by gating features like unlimited AI chat messages behind the pro plan.

### Sentry

[Sentry](https://docs.sentry.io/platforms/javascript/guides/react/) is used for error tracking and performance monitoring. It helps identify and debug production issues.

**Configuration**:

- Initialized in `src/lib/sentry.ts` with environment-based settings
- Integrated in router error handling (`src/router.tsx`) to capture routing errors
- Wrapped in Vite config (`vite.config.ts`) with `wrapVinxiConfigWithSentry` for source map uploads
- Error boundaries in root component (`src/routes/__root.tsx`) to catch React errors

**Features**:

- Error tracking with stack traces
- Performance monitoring
- Session replay for debugging
- Source map uploads for readable stack traces

### CodeRabbit

[CodeRabbit](https://coderabbit.ai) is used for automated code review. It provides AI-powered code review comments on pull requests to help maintain code quality.

### Netlify Deployment

The application is deployed to [Netlify](https://www.netlify.com/) with specific configuration for TanStack Start and Convex.

**TanStack Start Setup**:

- Uses `@netlify/vite-plugin-tanstack-start` plugin in `vite.config.ts`
- TanStack Start requires proper SSR (Server-Side Rendering) configuration
- The plugin handles the build and deployment process

**Convex Backend**:

- Convex runs separately from the frontend deployment
- The Convex backend is deployed independently using `npx convex deploy`
- Environment variables for Convex are configured in the Convex dashboard

**Environment Variables**:

- Frontend environment variables (prefixed with `VITE_`) are set in Netlify
- Convex environment variables are set in the Convex dashboard
- Both frontend and backend need their respective environment variables configured

For more details on deploying TanStack Start applications, see the [official deployment guide](https://tanstack.com/start/docs/framework/react/guides/deploying).

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- pnpm (recommended package manager)

### Installation

1. Clone the repository:

```bash
git clone <repository-url>
cd braiser
```

2. Install dependencies:

```bash
pnpm install
```

3. Set up Convex:

```bash
npx convex dev
```

This will guide you through setting up your Convex project and configure the necessary environment variables.

### Development

Start the development server:

```bash
pnpm dev
```

This command runs both the web server and Convex development environment concurrently.

### Building

Build the application for production:

```bash
pnpm build
```

### Other Commands

- `pnpm lint` - Run TypeScript and ESLint checks
- `pnpm format` - Format code with Prettier

## Project Structure

```
braiser/
├── convex/              # Convex backend
│   ├── betterAuth/      # BetterAuth component configuration
│   ├── recipeAgent/      # Recipe AI agent implementation
│   │   ├── agent.ts     # Agent instance and instructions
│   │   ├── tools.ts     # Agent tools (scraping, proposals, etc.)
│   │   └── schemas.ts   # Zod schemas for agent tools
│   ├── auth.ts          # Authentication setup with BetterAuth
│   ├── schema.ts        # Convex database schema
│   ├── recipes.ts       # Recipe queries and mutations
│   ├── r2.ts            # Cloudflare R2 integration
│   └── convex.config.ts # Convex app configuration
├── src/
│   ├── routes/          # TanStack Router file-based routes
│   │   ├── _authenticated/  # Protected routes
│   │   ├── _unauthenticated/ # Public routes
│   │   └── api/         # API routes (auth handlers)
│   ├── components/      # React components
│   │   ├── recipes/     # Recipe-related components
│   │   ├── layout/      # Layout components (header, nav)
│   │   ├── settings/    # Settings pages
│   │   └── ui/          # Reusable UI components
│   ├── lib/             # Utility functions and helpers
│   │   ├── auth-client.ts    # BetterAuth client
│   │   ├── auth-server.ts    # BetterAuth server setup
│   │   ├── r2-upload.ts      # R2 upload utilities
│   │   └── sentry.ts          # Sentry initialization
│   ├── router.tsx       # Router configuration
│   └── styles/          # Global styles
├── public/              # Static assets
└── package.json         # Dependencies and scripts
```
