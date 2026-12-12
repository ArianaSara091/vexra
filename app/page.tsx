'use client';

import App from '../src/App';

/**
 * Transitional Next.js entry point.
 * Existing VEXRA screens and API integrations remain mounted while routes,
 * server rendering and backend handlers are migrated incrementally.
 */
export default function HomePage() {
  return <App />;
}
