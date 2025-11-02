# braiser

An AI-powered recipe companion that helps you collect, refine, and reinvent recipes.

## Overview

braiser is designed to be your intelligent cooking assistant, providing tools to manage recipes, experiment with variations, and discover new culinary possibilities through AI-powered suggestions and refinements.

## Tech Stack

- **[TanStack Start](https://tanstack.com/start)** - Full-stack React framework for building modern web applications
- **[Convex](https://www.convex.dev/)** - Backend-as-a-Service with real-time data synchronization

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
├── convex/          # Convex backend (queries, mutations, schema)
├── src/
│   ├── routes/      # TanStack Router file-based routes
│   ├── router.tsx   # Router configuration
│   └── styles/      # Global styles
├── public/          # Static assets
└── package.json     # Dependencies and scripts
```

## Development Notes

⚠️ **Note**: The tasks feature currently in the codebase is part of a proof-of-concept and will be removed in future updates as the recipe-focused features are developed.

## License

[Add your license here]
