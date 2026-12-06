# Sahulat — Everyday Services Platform (MERN + Socket.IO)

Built for **Saylani IT FemHack 2026 — MWAD Final (Batch 18)**.

Sahulat is a full-stack Pakistani everyday services platform where **Customers** book, pay for, review, and live-track home, health, and tutoring services; **Providers** upload verification documents, configure weekly availability calendars, and manage jobs in real time; and a **Single Admin** governs users, services, provider verification, revenue metrics, and CSV/PDF reports.

---

## Core & Stretch Features

### Core Tasks (100% Complete)
1. **Auth & RBAC (`Customer` / `Provider` / `Admin`)**
   - `bcryptjs` password hashing, JWT bearer auth (kept strictly in React memory — never `localStorage`), email OTP verification via Nodemailer.
   - **Single-Admin Lock:** Only **1** Admin account can be registered (using `ADMIN_INVITE_CODE`). Subsequent Admin signups return `403`.
   - **Self-Deactivation Guard:** The Admin cannot deactivate their own account (`403` enforced server-side + locked UI badge).
   - **User Profiles & Optional DP Upload:** All roles can update profile details and upload an optional profile picture (`Multer` memoryStorage + Cloudinary).
2. **Provider Onboarding & Verification**
   - Multi-document upload via `Multer` memory storage (`Cloudinary` in production, zero local disk writes for Vercel Serverless compatibility).
   - Admin approves/rejects with reason; verified badge displayed to Customers.
3. **Booking Lifecycle & Immutable Audit History**
   - Sequential tracking numbers (`SH-2026-0001`, `SH-2026-0002`, ...).
   - Strict state transitions: `Requested -> Accepted -> On the way -> In Progress -> Completed` (plus `Cancelled`).
   - Append-only `statusHistory` enforced by Mongoose hooks (never editable or deletable).
4. **Real-Time Socket.IO + Polling Fallback**
   - JWT-authenticated Socket.IO rooms for instant status changes and new-job alerts.
   - Automatic HTTP polling fallback for Vercel Serverless environments where persistent WebSockets drop.
   - Stored MongoDB notifications with unread counter and mark-as-read / mark-all-read.
5. **Simulated Sahulat Wallet, Idempotent Payment & Receipt Page**
   - Virtual **PKR** balance stored in MongoDB (default `5000 PKR` for new Customers; **no** external payment gateway).
   - Simulated **Add Cash** top-up (`POST /api/wallet/topup`) logging `Credit` entries in `Transaction`.
   - **Bulletproof Idempotency (`POST /api/wallet/pay/:bookingId`):**
     - Requires unique `x-idempotency-key` header (or body `idempotencyKey`), stored with `unique: true, sparse: true` index on `Transaction`.
     - Replaying the same key returns the existing successful transaction & receipt (`200 OK`) with **zero double-charge**.
     - Atomic balance check & deduction (`User.findOneAndUpdate({ _id, walletBalance: { $gte: amount } }, { $inc: { walletBalance: -amount } })`) with automatic rollback if booking update or transaction insert fails.
     - Immediate frontend button lock (`isPaying`) during processing.
   - Printable **Receipt Page (`/receipt/:bookingId`)** with Transaction ID, Tracking ID, Idempotency reference, service/provider details, timestamp, and `Print / Save`.
6. **Admin Dashboard**
   - Bookings filtered by **status**, **category**, **area**, and **search query**.
   - **Total Simulated Revenue** KPI card (`Paid` vs `Unpaid` counts).
   - User directory with profile inspection modal & activate/deactivate control.
   - Dynamic service catalog management with 4 built-in starter services auto-initialized when the DB is empty.

### Stretch Goals (Extra Credit — All 4 Complete)
1. **QR Code on Receipt + Public Tracking Page (`/track/:trackingNumber`)**
   - Every receipt renders a scannable QR code (`qrcode.react`) pointing to `/track/:trackingNumber`.
   - Public page requires no login, auto-polls every 8s, displays progress stepper & immutable `statusHistory`, and strictly strips sensitive customer phone/email/address.
2. **CSV & PDF Export of Admin Reports**
   - Client-side CSV export with spreadsheet formula-injection sanitization.
   - Client-side PDF report generation using `jsPDF` + `jspdf-autotable` (zero disk writes).
3. **Reviews & Rating Aggregation**
   - Customers submit 1 review (1–5 stars + comment) per `Completed` booking (`Review` model with unique `bookingId`).
   - Recalculates Provider `averageRating` and `totalReviews` via aggregation and displays ratings across HomePage, Provider cards, and Booking form.
4. **Provider Availability Calendar & Slot Conflict Prevention**
   - Providers toggle active weekdays and time slots (`PATCH /api/providers/availability`).
   - Customers see live open/booked slots per date (`GET /api/providers/:id/slots?date=YYYY-MM-DD`).
   - Backend enforces double-booking prevention and returns **`409 Conflict`** if a slot is unavailable or already booked.

---

## Architecture Diagram

### Mermaid
```mermaid
flowchart LR
  subgraph Client["Frontend (React + Vite — Vercel)"]
    UI["Pages & Dashboards\n(Home, Customer, Provider, Admin)"]
    Receipt["ReceiptPage + QRCodeSVG"]
    Track["PublicTrackingPage\n(/track/:trackingNumber)"]
    Export["CSV / PDF Export\n(jsPDF + autoTable)"]
    AuthMem["In-Memory JWT\n(React Context + Axios)"]
    SocketC["Socket.IO Client\n+ Polling Fallback"]
  end

  subgraph Server["Backend (Node.js + Express — Vercel Serverless)"]
    API["REST API Routes\n(/auth, /services, /providers,\n/bookings, /wallet, /reviews,\n/notifications, /admin)"]
    MW["JWT + RBAC + Ownership\n+ Multer (MemoryStorage)"]
    Wallet["Atomic Idempotent Wallet\n(x-idempotency-key + rollback)"]
    SocketS["Socket.IO Server\n(JWT Auth Rooms)"]
    Mailer["Nodemailer\n(OTP & Alerts)"]
  end

  subgraph Data["Data & External Storage"]
    Mongo[("MongoDB + Mongoose\nUsers, Services, Bookings,\nTransactions, Reviews, Notifications")]
    Cloud[("Cloudinary\nProvider Docs & User Avatars")]
  end

  UI --> AuthMem --> API
  Receipt --> API
  Track --> API
  UI --> Export
  SocketC <-->|WebSocket / Poll| SocketS
  API --> MW --> Mongo
  API --> Wallet --> Mongo
  MW --> Cloud
  API --> Mailer
  API --> SocketS
```

### ASCII Fallback
```text
+----------------------------------+        HTTPS (Bearer JWT)       +-----------------------------------+
|  FRONTEND (React + Vite, JS)     | ------------------------------> |  BACKEND (Express.js, JS)         |
|  - Home, Auth, 3 Dashboards      |                                 |  - JWT + RBAC + Ownership MW      |
|  - ReceiptPage + QRCodeSVG       | <---- Socket.IO / Polling ----> |  - Atomic Idempotent Wallet       |
|  - Public /track/:trackingNumber |                                 |  - Slot Conflict Check (409)      |
|  - CSV & jsPDF Export            |                                 |  - Multer MemoryStorage           |
+----------------------------------+                                 +-----------------+-----------------+
                                                                                       |
                                                                      +----------------+----------------+
                                                                      v                                 v
                                                       +-----------------------------+   +---------------------------+
                                                       | MongoDB (Mongoose)          |   | Cloudinary & Nodemailer   |
                                                       | Users, Services, Bookings,  |   | - Verification Docs / DP  |
                                                       | Transactions, Reviews,      |   | - 6-digit Email OTP       |
                                                       | Notifications               |   +---------------------------+
                                                       +-----------------------------+
```

---

## Pure JavaScript Structure (Exported ZIP / Vercel)

```text
frontend/
  ├── src/
  ├── public/
  ├── index.html
  ├── package.json
  ├── vite.config.js
  ├── vercel.json
  └── .env.example

backend/
  ├── api/index.js          # Vercel Serverless entry
  ├── config/
  ├── controllers/
  ├── data/store.js         # Dual-mode MongoDB + clean in-memory store
  ├── middleware/
  ├── models/               # User, Service, Booking, Transaction, Review, Notification
  ├── routes/
  ├── services/
  ├── postman/Sahulat_API_Collection.json
  ├── app.js
  ├── server.js
  ├── package.json
  ├── vercel.json
  └── .env.example
```

---

## Local Setup & Environment Variables

### 1. Backend (`backend/.env`)
```env
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/sahulat
JWT_SECRET=replace_with_a_long_random_secret
ADMIN_INVITE_CODE=SAHULAT-ADMIN-2026
CLIENT_URL=http://localhost:5173
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
SMTP_FROM=Sahulat <no-reply@sahulat.pk>
```

> **Note on Zero Dummy Accounts:** By design, no hardcoded/dummy user accounts or bookings are pre-seeded. Only the 4 default service catalog items auto-initialize when the database is empty. To create the **single Admin account**, register via the Auth page (`Role: Admin`) with your `ADMIN_INVITE_CODE`. Once 1 Admin exists, Admin registration locks automatically.

```bash
cd backend
npm install
npm run dev
```

### 2. Frontend (`frontend/.env`)
```env
VITE_API_URL=http://localhost:5000
VITE_SOCKET_URL=http://localhost:5000
```

```bash
cd frontend
npm install
npm run dev
```

### 3. Postman Collection
Import `postman/Sahulat_API_Collection.json` into Postman, set `baseUrl` (`http://localhost:5000` or your deployed Vercel backend URL), and run requests sequentially.

---

## AI Tool Disclosure (Required by Hackathon Rules)

In accordance with the Saylani IT FemHack 2026 rules (*Section 9: "AI coding assistants, public libraries and the Sahulat Data Pack are allowed. Declare AI tools in your README."*):
- **Google AI Studio / Gemini** was used as an AI coding assistant during architecture design, full-stack MERN scaffolding, debugging, UI refinement, and documentation drafting.
- Open-source libraries used: `react`, `react-router-dom`, `react-hook-form`, `axios`, `tailwindcss`, `motion`, `lucide-react`, `socket.io`, `socket.io-client`, `qrcode.react`, `jspdf`, `jspdf-autotable`, `express`, `mongoose`, `bcryptjs`, `jsonwebtoken`, `multer`, `cloudinary`, `nodemailer`, `cors`, `dotenv`.
