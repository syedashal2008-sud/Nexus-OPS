# Nexus Operations Suite — Frontend Billing & Workflow Portal

A fast, 100% client-side **React 19 + TypeScript + Vite + Tailwind CSS** operations management platform featuring role-based portals, client records, project milestone tracking, task boards, itemized invoicing, PDF downloads, and interactive financial reporting persisted locally in the browser.

---

## Key Features

- **Instant Role Portals**: One-click entry into **Admin**, **Manager**, **Team Member**, and **Client** workspaces, plus email sign-in for custom accounts created in the Admin Console.
- **Clients & Projects**: Client directory with billing terms, project portfolio tracking, interactive milestone checklists, and 1-click **Milestone → Invoice** generation.
- **Tasks & Execution**: List and 4-column Kanban board views with status transitions, priority tags, and logged-hour tracking.
- **Billing & PDF Exports**: Itemized invoice builder, print-ready corporate preview modal, client-side PDF generation via `jsPDF`, and full/partial payment recording.
- **Dynamic Reports & Admin Console**: Multi-filter financial & utilization reports with CSV export, user/role management, team capacity allocation, system settings, and audit trail.
- **Zero-Backend Persistence**: Relational state lives in `src/lib/store.ts` and persists automatically in browser `localStorage`.

---

## Installation & Deployment

```bash
# Install dependencies
npm install

# Run local frontend dev server on port 3000
npm run dev

# Build static production bundle (outputs to dist/)
npm run build

# Preview production bundle locally
npm run preview
```

Deploy the generated `dist/` folder directly to any static host (Vercel, Netlify, Cloudflare Pages, or GitHub Pages) with zero server setup.
