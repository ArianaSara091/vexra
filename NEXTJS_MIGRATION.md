# VEXRA Next.js migration

## Migration status

This branch starts the Next.js App Router foundation. It is not production-ready and must not be deployed over the current cPanel application yet.

## Current bridge

- Next.js App Router provides the document layout and route entry points.
- Existing React screens are mounted through a temporary compatibility entry point so existing features are not discarded while they are migrated.
- The existing Express API, SQLite storage, authentication and payment flows remain the system of record for now.

## Required phases before production cutover

1. Migrate each existing route to native App Router pages and layouts.
2. Move API endpoints from Express to Next.js Route Handlers, preserving validation, rate limits, authentication and authorization.
3. Keep SQLite data and existing user IDs; add migration/backup and rollback procedures.
4. Migrate uploads, email, Stripe webhooks, token transfers and admin-only operations.
5. Add automated tests for auth, profiles, friends, clans, shop, token ledger, premium and admin panel.
6. Configure cPanel Node.js startup and deployment for Next.js; verify static assets, writable storage and process restart.
7. Run production build and staging smoke tests before changing the live document root.

Do not remove the legacy Express backend or current deployment artifacts until every phase passes.
