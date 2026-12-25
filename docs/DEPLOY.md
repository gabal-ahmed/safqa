# Deployment

| Part | Where |
|---|---|
| Frontend | https://safqa-zeta.vercel.app (Vercel project `safqa`) |
| API and WebSocket | https://safqa-api-nine.vercel.app (Vercel project `safqa-api`, container built from the root `Dockerfile`) |
| Database | Neon PostgreSQL, free plan, database `safqa_demo` |

## API

Deploy a folder holding only `src/`, `pom.xml`, `Dockerfile` and this `vercel.json`:

```json
{ "framework": "container", "regions": ["fra1"] }
```

Environment variables: `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=10`, `SPRING_JPA_SHOW_SQL=false`, `JWT_SECRET_KEY` (Base64, never the one in `application.properties`), `PORT=8080`, `APP_CLUSTER_MODE=postgres`.

Use the direct (not pooled) Neon host: advisory locks and `LISTEN` do not work through its pooler.

`APP_CLUSTER_MODE=postgres` is needed because Vercel may run several copies of the server. Copies then share the auction lock, live updates and uploaded images through PostgreSQL. Without it (local development) nothing changes.

## Frontend

Deploy `frontend/` with `VITE_API_BASE_URL=https://safqa-api-nine.vercel.app/api/v1`, `VITE_DEMO_ACCOUNTS=true` and `VITE_DEMO_ADMIN=false`.

## Refill the demo data

This wipes the hosted database. Auctions end within days, so run it shortly before a presentation:

```bash
API_BASE=https://safqa-api-nine.vercel.app/api/v1 DEMO_DATABASE_URL='postgresql://...' DEMO_ADMIN_PASSWORD='...' node frontend/scripts/seed-demo.mjs
```

To add the extra property and mixed listings to a database that is already in use, without deleting anything, run `DEMO_DATABASE_URL=... node frontend/scripts/add-demo-listings.mjs`. `seed-demo.mjs` already includes them.

## Limits

The API stops after 5 idle minutes; the next visit takes about 12 seconds, and auctions that ended meanwhile are settled then. Uploads above 4.5 MB are rejected by Vercel.
