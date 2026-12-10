<div align="center">

# Code With Rahul

**Full-Stack Developer Portfolio · Technical Writing · Interactive Web Craft**

A personal developer portfolio and digital garden built with React, TypeScript, Vite, MDX, and Supabase—designed to showcase engineering projects, technical articles, book notes, photography, and an interactive resume.

<p>
  <img src="https://img.shields.io/badge/React-18.2.0-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 18.2.0" />
  <img src="https://img.shields.io/badge/TypeScript-5.2.2-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.2.2" />
  <img src="https://img.shields.io/badge/Vite-6.4.5-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6.4.5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4.0-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 3.4.0" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Vercel-Serverless-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
</p>

<p>
  <a href="https://code-with-rahul.vercel.app">
    <img src="https://img.shields.io/badge/Visit_Live_Portfolio-code--with--rahul.vercel.app-00DC82?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Portfolio" />
  </a>
</p>

</div>

---

## Project Preview

<div align="center">
  <img src="./public/preview.png" alt="Code With Rahul Portfolio Preview" width="840" />
</div>

---

## About the Project

**Code With Rahul** serves as my home on the web—bringing together my software engineering projects, work experience, long-form technical articles, book reflections, and photography in one fast, responsive application. Visitors can browse code-highlighted MDX articles, inspect an interactive high-DPI resume, explore my GitHub activity, chat with an AI portfolio assistant, and book a call or send a message directly.

---

## Features

- **Hero & Identity:** Interactive introduction with theme-aware avatar, status/location details, quick navigation, and direct social links.
- **Projects & Work Experience:** Filterable project showcase (`/projects`, `/projects/:slug`) and work experience timeline (`/experience`).
- **Technical Blog & RSS Feed:** MDX-powered articles (`/blog`, `/blog/:slug`) with PrismJS syntax highlighting, reading progress pill, Giscus discussions, and auto-generated RSS (`/feed.xml`).
- **Bookshelf & Thoughts:** Curated reading shelf with dedicated MDX reflection pages (`/thoughts/:slug`).
- **Custom High-DPI Resume Viewer:** Client-side PDF.js viewer (`/resume`) with crisp device-pixel-ratio rendering, zoom controls, page navigation, and one-click PDF download.
- **Photo Gallery & Reactions:** Responsive gallery (`/photos`) with persistent per-photo likes and unlikes.
- **Achievements, Gears & Setup:** Dedicated pages for certificates (`/certificates`), hardware/desk gears (`/gears`), VS Code extensions (`/extensions`), and bucket list (`/bucket-list`).
- **GitHub Contributions:** Live GitHub contribution calendar visualization on the home page.
- **Privacy-Preserving Counters:** Salted, atomic Supabase counters for unique site visitors, per-blog views, post likes, post claps, and photo likes.
- **Interactive Utilities:** `Ctrl+K` Command Palette search, AI portfolio chat assistant, Cal.com call embed, newsletter subscription, Contact form (`/contact`), and Light/Dark mode toggle.

---

## Tech Stack

| Layer | Technologies | Role |
|---|---|---|
| **Frontend** | React `18.2.0`, TypeScript `5.2.2`, React Router `7.18.3` | Component architecture, routing, and type safety |
| **Build & Styling** | Vite `6.4.5`, Tailwind CSS `3.4.0`, PostCSS, Tailwind Typography | Bundling, responsive utility styling, and prose formatting |
| **Motion & UI** | Framer Motion `12.23.25`, Lucide React, React Icons, Zustand `5.0.11` | Page transitions, micro-interactions, icons, and state management |
| **Content** | MDX (`@mdx-js/rollup`, `@mdx-js/react`), PrismJS | Long-form blog posts, book notes, and code highlighting |
| **Document Viewer** | PDF.js (`pdfjs-dist` `5.4.530`) | High-DPI canvas rendering for the interactive resume |
| **Backend & Data** | Vercel Serverless (`/api/*`), Supabase (`@supabase/supabase-js`) | Atomic PostgreSQL RPC counters, contact, chat, GitHub, and OG routes |
| **Integrations** | Giscus, Cal.com Embed, Resend, Groq | Comments, call scheduling, email delivery, and AI chat |

---

## Project Structure

```text
code-with-rahul/
├── api/                     # Vercel serverless functions (visit, views, likes, claps, photo-likes, contact, chat, github, og)
├── public/                  # Static assets, preview.png, resume PDF, and generated feed.xml
├── scripts/
│   └── generate-feed.ts     # Generates public/feed.xml from blog metadata and MDX content
├── src/
│   ├── components/          # UI sections, Navbar, Footer, CommandPalette, ChatWidget, Bookshelf, SEO
│   ├── content/             # MDX articles (blog/) and book reflections (thoughts/)
│   ├── data/                # Structured metadata for blogs, thoughts, photos, and contributions
│   ├── hooks/               # Custom hooks for counters, views, likes, claps, and theme
│   ├── lib/                 # Visitor ID persistence, Supabase client, contact & utility helpers
│   ├── pages/               # Route pages (About, AllProjects, BlogList, Certificates, Contact, Photos, Resume, etc.)
│   ├── store/               # Zustand stores for UI and app state
│   ├── App.tsx              # Application routes and layout shell
│   └── main.tsx             # React entry point
├── supabase/                # PostgreSQL schemas and atomic RPC SQL migrations
├── tests/                   # Automated unit tests for visitor, views, and reaction counters
├── index.html               # HTML entry and structured metadata
├── og-meta.config.ts        # Central SEO and Open Graph metadata configuration
├── package.json             # Dependencies and npm scripts
└── vercel.json              # Security headers and Vercel rewrite rules
```

---

## Getting Started

1. **Prerequisites:** [Node.js](https://nodejs.org/) (v18+) and `npm`
2. **Clone the repository:**
   ```bash
   git clone https://github.com/rahulde2007/code-with-rahul.git
   cd code-with-rahul
   ```
3. **Install dependencies:**
   ```bash
   npm install
   ```
4. **Configure environment variables (optional for basic UI, required for full API features):**
   Copy `.env.example` to `.env.local` and set your local values (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VISITOR_HASH_SALT`, and optional integration keys).
5. **Start the development server:**
   ```bash
   npm run dev
   ```

---

## Available Scripts

| Script | Command | Description |
|---|---|---|
| `npm run dev` | `vite` | Starts the Vite development server with local API middleware |
| `npm run preview` | `vite preview` | Serves the compiled production bundle locally for preview |
| `npm run generate:feed` | `tsx scripts/generate-feed.ts` | Generates `public/feed.xml` from blog posts |
| `npm run build` | `npx tsx scripts/generate-feed.ts && vite build` | Regenerates the RSS feed and builds the production app |
| `npm run prepare` | `husky` | Initializes Git hooks |

---

## Backend and Integrations

- **Supabase & Atomic RPCs:** Serverless endpoints under `api/` connect to PostgreSQL via `@supabase/supabase-js` using server-side credentials and atomic RPC functions (`record_site_visit`, `record_blog_view`, `increment_like`, `increment_clap`, `increment_photo_like`, `decrement_photo_like`). Browser visitor IDs are salted and SHA-256 hashed on the server before storage.
- **Localhost Protection:** Client hooks and API endpoints guard against counting `localhost` / `127.0.0.1` development traffic in production totals.
- **Serverless APIs & Integrations:** Includes `/api/contact` (message submission), `/api/subscribe` (newsletter), `/api/chat` (AI assistant), `/api/github` (contribution calendar), `/api/og` (dynamic Open Graph metadata), plus Giscus comments and Cal.com scheduling.

---

<div align="center">

## Author

### RAHUL DE

<p>
  <a href="https://github.com/rahulde2007/">
    <img src="https://img.shields.io/badge/GitHub-rahulde2007-181717?style=flat-square&logo=github&logoColor=white" alt="GitHub" />
  </a>
  <a href="https://www.linkedin.com/in/rahul-de-dev2026?utm_source=share_via&utm_content=profile&utm_medium=member_android">
    <img src="https://img.shields.io/badge/LinkedIn-Rahul_De-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn" />
  </a>
  <a href="https://x.com/rahulde_937">
    <img src="https://img.shields.io/badge/X-@rahulde__937-000000?style=flat-square&logo=x&logoColor=white" alt="X" />
  </a>
  <a href="https://www.instagram.com/rahulde_18/">
    <img src="https://img.shields.io/badge/Instagram-@rahulde__18-E4405F?style=flat-square&logo=instagram&logoColor=white" alt="Instagram" />
  </a>
  <a href="https://www.threads.com/@rahulde_18?xmt=AQG0A4Y5DGEYa7zWj0sHiOUGOKcP7UNyr28EMBpL6i-J42o">
    <img src="https://img.shields.io/badge/Threads-@rahulde__18-000000?style=flat-square&logo=threads&logoColor=white" alt="Threads" />
  </a>
  <a href="mailto:rahulde937@gmail.com">
    <img src="https://img.shields.io/badge/Email-rahulde937%40gmail.com-EA4335?style=flat-square&logo=gmail&logoColor=white" alt="Email" />
  </a>
</p>

</div>
