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
5. Run `npm run hash:admin-password` in an interactive terminal and enter a strong password of at least 12 characters. Copy the printed `ADMIN_PASSWORD_HASH` to `.env` and Netlify settings; the password is hidden while typing.
6. Set `SESSION_SECRET` to a random secret of at least 32 bytes. Generate one with:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

Open `http://localhost:5173` for the site. Do not commit `.env` or put these values in browser-side code.

## Deploy to Netlify

This project is a static HTML/CSS/JavaScript site, not a React/Vite application. Keep the repository root (the directory containing `package.json` and `netlify.toml`) as Netlify's base directory. The existing configuration sets:

- Build command: `npm run build`
- Publish directory: `dist`
- Functions directory: `backend/netlify/functions`
- Node.js runtime: 22
- Function bundler: esbuild

The build minifies the site CSS and browser JavaScript and bundles the QR-code library. Image assets are already small and compressed. Netlify deploys the contact and admin APIs as `/.netlify/functions/messages` and `/.netlify/functions/admin-auth`; `/api/*` is also rewritten to the matching function. Requests are same-origin, so no permissive CORS policy is needed. The site has separate static pages rather than client-side routing, so it intentionally has no catch-all SPA rewrite that could conceal missing pages or API errors.

Before deploying, add these environment variables in the Netlify site's environment-variable settings for the Production context:

- `MONGODB_URI` (required; use a MongoDB URI reachable from Netlify)
- `MONGODB_DB` (optional database name)
- `SESSION_SECRET` (required; random value of at least 32 bytes)
- `ADMIN_PASSWORD_HASH` (required; generate locally with `npm run hash:admin-password`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` (required for email notifications)
- `CONTACT_TO_EMAIL` (or `CONTACT_EMAIL`) for the notification recipient

Keep all values in Netlify's server-side environment settings. Do not commit `.env`, paste credentials into source code, or expose them to the browser. A contact message is reported as saved only after MongoDB confirms persistence; SMTP failure is reported separately and does not undo a saved message.

To enable continuous deployment, import the intended GitHub repository into Netlify and select its production branch. This local project directory must be in that repository; verify the repository and production site before linking or replacing an existing site. Add a custom domain in Netlify's domain settings, configure the requested DNS records, and wait for Netlify HTTPS provisioning. Update the canonical and social metadata in `frontend/index.html` if the canonical domain changes.

Run `npm test` and `npm run build` locally before deployment. After deployment, verify the site, `/.netlify/functions/admin-auth` (GET should return an unauthenticated status), and `/.netlify/functions/messages` (unauthenticated access must remain protected). Submit a real contact message only when intentionally testing production, since it is persisted and may send email.
