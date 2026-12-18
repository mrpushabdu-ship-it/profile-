# Elaf Abdumrpush — Portfolio & Message Inbox

The project root contains the npm configuration, with the responsive portfolio in `frontend/` and API code in `backend/`. The public site is built with accessible, dependency-free HTML, CSS, and JavaScript; the logo and favicon are provided in SVG and PNG formats.

The contact form collects a name, email, subject, and message. Backend code lives in `backend/`; submissions are stored persistently through the Mongoose `ContactMessage` model and trigger a server-side email notification. The private dashboard is at `/admin.html` (not linked from the public contact page); its server-protected inbox supports searching, read/unread filtering, message details, pagination, status changes, and confirmed deletion.

Contact submissions are limited to five per client IP in each 15-minute window. The limiter stores an HMAC of the client IP and automatically expires its MongoDB counter documents; raw IP addresses are not stored by the limiter.

The Contact section includes a browser-based QR generator. It opens with the portfolio URL prefilled and supports generating, sharing, downloading, copying, printing, and clearing QR codes.

## Configure local development

Run all development servers from the project root with `npm run dev`. This starts the frontend at `http://localhost:5173` and the API at `http://localhost:3001`; the frontend proxies `/.netlify/functions/*` requests to the backend. For separate terminals, use `npm run dev:backend` and `npm run dev:frontend`. The frontend command builds the static files before starting. Avoid duplicate servers on the same ports; set `BACKEND_PORT` or `FRONTEND_PORT` in `.env` to use different ports.

1. Copy `.env.example` to `.env`.
2. Set `MONGODB_URI` to a MongoDB connection string and optionally choose `MONGODB_DB`. Replace any sample username, password, and cluster placeholders with real provider values. Use a reachable MongoDB host for deployment; `localhost` only works when MongoDB runs on the same machine as the server. Keep the URI server-side and out of source control.
3. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and a verified `SMTP_FROM` for your email provider.
4. Set `CONTACT_TO_EMAIL` (or `CONTACT_EMAIL`) to the inbox that should receive notifications.
5. Run `npm run hash:admin-password` in an interactive terminal and enter a strong password of at least 12 characters. Copy the printed `ADMIN_PASSWORD_HASH` to `.env` and Render settings; the password is hidden while typing.
6. Set `SESSION_SECRET` to a random secret of at least 32 bytes. Generate one with:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

Open `http://localhost:5173` for the site. Do not commit `.env` or put these values in browser-side code.

## Deploy frontend and backend to Render

The root `render.yaml` Blueprint defines a separate static frontend and Node.js API service. Link the GitHub repository to Render and create or sync the Blueprint from the repository's `main` branch. The frontend builds with `npm install && npm run build` and publishes `dist`; the backend builds with `npm install`, starts with `npm start`, and exposes `/healthz` for health checks. Render provides separate URLs for the frontend and backend, and the Blueprint wires the API origin and allowed frontend origin between them.

When Render prompts for environment values, set `MONGODB_URI` to a MongoDB URI reachable from Render (a local `mongodb://localhost:27017/...` URI will not work there), and use `MONGODB_DB=home` or your chosen production database. Set `ADMIN_PASSWORD_HASH` using `npm run hash:admin-password`. Render generates `SESSION_SECRET`. Provide `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` to enable email notifications; `CONTACT_TO_EMAIL` is set to `home2026page@gmail.com`.

Keep credentials in Render's environment settings and in the ignored local `.env`; never commit them or expose them in browser code. Contact messages are saved to MongoDB before email notification is attempted, so SMTP failure does not undo a saved message. The private dashboard is available at `/admin.html` on the frontend service.

Run `npm test` and `npm run build` locally before deployment. After syncing the Blueprint, verify the frontend URL, the backend URL's `/healthz` endpoint, and the admin dashboard. Submit a real contact message only when intentionally testing production, since it is persisted and may send email.
