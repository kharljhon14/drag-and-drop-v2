# Deployment (GCP)

## Build (local)

```sh
npm install
npm run build
```

## Run (local)

```sh
npm run start
```

The `start` script binds to `0.0.0.0` and respects `PORT`.

## Docker (Cloud Run)

Build the image from `drag-and-drop/`:

```sh
docker build -t drag-and-drop .
```

Run locally:

```sh
docker run --rm -p 8080:8080 drag-and-drop
```

Cloud Run deploy (example):

```sh
gcloud run deploy drag-and-drop \
  --source . \
  --region us-central1
```

## Environment variables

Copy `.env.example` and set as needed:

- `VITE_WEBENGINE` (default: `-dev.webengine.zesty.io`)
- `VITE_WEBENGINE_PROTO` (default: `https://`)
- `VITE_PVL_PROXY_HOST`, `VITE_PVL_PROXY_PATH` (optional, for PVL proxy)

Proxy-only (npm):
- `PVL_PROXY_HOST`, `PVL_PROXY_PORT`
- `SSL_KEY_FILE`, `SSL_CRT_FILE`
- `PVL_PROXY_ALLOWED_SUFFIX`

## SPA routing

If hosting as static files (GCS/App Engine), configure a rewrite so all paths serve `index.html`.

## Health checks

No explicit health endpoint is required. Use the root path (`/`) for basic checks.
