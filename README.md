# 1 Million Checkboxes

A real-time collaborative checkbox wall built with Node.js, Express, Socket.IO, and Valkey/Redis.

Open it in two browser windows, click a checkbox in one, and watch the other update instantly. The fun part is simple. The engineering underneath is the real story: persistent shared state, WebSocket fan-out, Redis-compatible Pub/Sub, rate limiting, and a Dockerized backing store.

## Built-In Rate Limiting

This project does not blindly trust the browser.

Every socket gets a server-side cooldown before it can send another checkbox update. If a client clicks too fast, the server rejects the event and sends back a `server:error` message instead of letting spammy traffic hammer Redis or flood every connected browser.

That means the app has a real abuse-control layer, not just a pretty real-time UI.

```txt
Client clicks checkbox
  |
  v
Server checks socket cooldown
  |
  +-- Too fast? Send server:error and stop
  |
  +-- Allowed? Persist to Valkey/Redis and broadcast update
```

## Why This Project Hits Different

Most checkbox demos stop at local state.

This one behaves like a tiny distributed system:

- Every connected client sees checkbox changes in real time.
- Checkbox state survives refreshes through Valkey/Redis persistence.
- Updates are published through an internal Pub/Sub channel so the architecture can grow beyond one server process.
- Per-socket rate limiting protects Redis, Socket.IO broadcasts, and connected clients from noisy traffic.
- The app is small enough to understand, but designed around patterns used by real collaborative products.

## Demo Behavior

1. A user opens the page and fetches the current checkbox state from `/checkboxes`.
2. The browser renders the checkbox grid.
3. When a checkbox changes, the client emits `client:checkbox:change` over Socket.IO.
4. The server rate-limits the socket. If the user is clicking too fast, the update is rejected immediately.
5. If the update is allowed, the server writes the new state to Valkey/Redis, then publishes the update.
6. Subscribers receive the message and broadcast `server:checkbox:change` to every connected client.
7. Every browser updates the changed checkbox immediately.

## Architecture

```txt
Browser
  |
  |  Socket.IO event: client:checkbox:change
  v
Node.js + Express + Socket.IO
  |
  |  Persist checkbox state
  v
Valkey / Redis
  |
  |  Pub/Sub: internal:server:checkbox:change
  v
Socket.IO broadcast
  |
  v
All connected browsers update live
```

## Tech Stack

- **Node.js** for the application runtime
- **Express** for static file serving and HTTP APIs
- **Socket.IO** for real-time browser/server communication
- **ioredis** for Valkey/Redis commands and Pub/Sub
- **Valkey** as the Redis-compatible data store
- **Docker Compose** for running the backing store locally
- **pnpm** for dependency management

## Features

- Real-time checkbox synchronization across clients
- Shared persisted state via Valkey/Redis
- Redis-compatible Pub/Sub broadcast pipeline
- **Server-side per-socket rate limiting to block rapid-fire checkbox spam**
- Health endpoint at `/health`
- State endpoint at `/checkboxes`
- Single-page frontend served from `public/index.html`
- Docker Compose setup for the data layer

## Getting Started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Start Valkey

```bash
docker compose up -d
```

This starts Valkey on port `6379`.

### 3. Run the app

```bash
node index.js
```

The server runs at:

```txt
http://localhost:8000
```

Open that URL in multiple tabs or browsers to see real-time updates.

## API

### `GET /health`

Returns a quick server health response.

```json
{
  "message": "heathy server "
}
```

### `GET /checkboxes`

Returns the current checkbox state.

```json
{
  "checkboxes": [false, true, false]
}
```

## Socket Events

### Client to Server

```js
socket.emit("client:checkbox:change", {
  index: 12,
  checked: true
});
```

### Server to Client

```js
socket.on("server:checkbox:change", ({ index, checked }) => {
  // update local checkbox UI
});
```

### Rate Limit Error

```js
socket.on("server:error", ({ error }) => {
  // show error to user
});
```

## Scaling Notes

The current demo is configured to render `100` checkboxes:

- Server: `CHECKBOX_SIZE` in `index.js`
- Client: `CHECKBOX_COUNT` in `public/index.html`

To push toward the full one-million-checkbox idea, increase those values and add viewport virtualization on the frontend so the browser only renders the visible slice of the grid. The backend shape already points in the right direction: state is centralized in Valkey/Redis and updates flow through Pub/Sub instead of being trapped inside one local process.

For a production-grade million-checkbox version, the next upgrades would be:

- Store checkbox state as a Redis bitmap instead of a large JSON array
- Add frontend virtualization for smooth rendering
- Move rate limiting into Redis for multi-instance consistency
- Use the Socket.IO Redis adapter for cross-instance broadcasts
- Add authentication or anonymous session identity
- Add metrics for connected clients, update rate, and Redis latency

## Project Structure

```txt
.
+-- docker-compose.yml      # Valkey service
+-- index.js                # Express server, Socket.IO handlers, Redis persistence
+-- redis-connection.js     # Redis/Valkey client connections
+-- public/
|   +-- index.html          # Realtime checkbox UI
+-- package.json
+-- pnpm-lock.yaml
```

## What I Learned

This project is a clean playground for the core ideas behind collaborative software:

- Real-time event design
- Server-side validation and throttling
- Shared state persistence
- Pub/Sub fan-out
- Dockerized infrastructure
- The difference between a working demo and a scalable architecture

It looks like a grid of checkboxes. Under the hood, it is a live synchronization system.
