# Switchback Solutions

A modern Astro website for Switchback Solutions, a consultancy that creates digital solutions for land conservancies and trail organizations.

## Getting Started

### Prerequisites

- Node.js 18+ and npm

### Installation

```bash
npm install
```

### Development

Start the development server:

```bash
npm run dev
```

The site will be available at `http://localhost:4321`

### Build

Build for production:

```bash
npm run build
```

### Preview

Preview the production build:

```bash
npm run preview
```

### Deploy

A merge to `main` deploys after the tests pass. The job needs the GitHub Actions secret `CLOUDFLARE_API_TOKEN`. To deploy by hand:

```bash
npm run deploy
```

Both build the site and publish `dist/` to the `switchbacksolutions-net` Cloudflare Worker. The Worker serves https://www.switchbacksolutions.net and redirects the apex domain and HTTP requests there.

The contact form needs the Worker secret `TURNSTILE_SECRET_KEY`, and the matching public site key in `src/pages/contact.astro`. The Turnstile widget must allow the hostname `www.switchbacksolutions.net`. Cloudflare's test secret always gives a 403 here, because it reports a different hostname.

## Project Structure

```
/
├── public/
├── src/
│   ├── components/
│   │   ├── Header.astro
│   │   └── Hero.astro
│   ├── layouts/
│   │   └── BaseLayout.astro
│   └── pages/
│       └── index.astro
└── package.json
```

## Design System

### Colors

- **Primary (Evergreen)**: `#2E5D47`
- **Secondary (Warm Sand)**: `#E7D9C4`
- **Accent (Sunset Amber)**: `#E6A85B`
- **Dark Slate**: `#1F1F1F`
- **Mist White**: `#F8F8F7`

### Fonts

- **Headings**: Raleway
- **Body**: Source Sans Pro


