/**
 * Navigation for the Admin Console and the Tenant Dashboard.
 *
 * This mirrors the screen list in the wireframe (spec §2) one-for-one, and each
 * entry names the phase that builds it — so the sidebar doubles as the build
 * plan's table of contents and nothing in the spec can be quietly dropped.
 *
 * `feature` marks an item gated by the tenant's plan feature flags (Phase 5).
 * The Phase 12 shell hides or locks those; until then they render but are
 * clearly labelled.
 *
 * Labels are the page's own title, word for word (Phase 35): the sidebar said
 * "Chat & Call Playground" and the page said "Playground", and a reader who
 * clicks one name and lands on another wonders if they are in the right place.
 */

import {
  Activity,
  Palette,
  BadgeIndianRupee,
  Bell,
  Blocks,
  BookOpen,
  Bot,
  Braces,
  Building2,
  CreditCard,
  Database,
  FileSignature,
  FileText,
  Gauge,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  MessageSquare,
  Receipt,
  Settings,
  Shield,
  Sparkles,
  Tags,
  UserCog,
  Users,
  Workflow,
} from 'lucide-react';

export const adminNav = [
  {
    section: 'Business',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, phase: 3, end: true },
      { to: '/admin/leads', label: 'Leads & Onboarding', icon: Sparkles, phase: 3 },
      { to: '/admin/contracts', label: 'Contracts', icon: FileSignature, phase: 4 },
      { to: '/admin/plans', label: 'Plans & Pricing', icon: Tags, phase: 5 },
    ],
  },
  {
    section: 'Customers',
    items: [
      { to: '/admin/customers', label: 'Customer Directory', icon: Building2, phase: 6 },
      { to: '/admin/tickets', label: 'Support Tickets', icon: LifeBuoy, phase: 31 },
    ],
  },
  {
    section: 'Money',
    items: [
      { to: '/admin/payments', label: 'Payments & Invoices', icon: Receipt, phase: 9 },
      { to: '/admin/revenue', label: 'Revenue Dashboard', icon: BadgeIndianRupee, phase: 9 },
      { to: '/admin/usage', label: 'Usage & AI Cost', icon: Activity, phase: 29 },
    ],
  },
  {
    section: 'Communications',
    items: [
      { to: '/admin/notifications', label: 'Notification Center', icon: Bell, phase: 11 },
      { to: '/admin/email-templates', label: 'Email Templates', icon: Mail, phase: 10 },
    ],
  },
  {
    section: 'Platform',
    items: [
      { to: '/admin/staff', label: 'Staff & Roles', icon: UserCog, phase: 36 },
      { to: '/admin/audit', label: 'Security & Audit Log', icon: Shield, phase: 36 },
      { to: '/admin/settings', label: 'System Settings', icon: Settings, phase: 36 },
      { to: '/admin/design-system', label: 'Design System', icon: Palette, phase: 34 },
    ],
  },
];

export const tenantNav = [
  {
    section: 'Overview',
    items: [{ to: '/app', label: 'Dashboard', icon: LayoutDashboard, phase: 12, end: true }],
  },
  {
    // Phase 38 — talking to customers on the connected channels.
    section: 'Engage',
    items: [
      { to: '/app/inbox', label: 'Inbox', icon: Inbox, phase: 39 },
      { to: '/app/bots', label: 'Bots', icon: Workflow, phase: 38 },
    ],
  },
  {
    section: 'Train',
    items: [
      { to: '/app/training', label: 'Training Studio', icon: Bot, phase: 13 },
      { to: '/app/knowledge', label: 'Data Sources', icon: Database, phase: 13 },
    ],
  },
  {
    section: 'Deploy',
    items: [
      { to: '/app/integrations', label: 'Integrations', icon: Blocks, phase: 22 },
      { to: '/app/playground', label: 'Playground', icon: MessageSquare, phase: 20 },
      { to: '/app/api-keys', label: 'API Keys & SDK', icon: KeyRound, phase: 26, feature: 'api_access' },
    ],
  },
  {
    section: 'Operate',
    items: [
      {
        to: '/app/reports',
        label: 'Reports Generator',
        icon: FileText,
        phase: 28,
        // Any one format is enough: a plan with Excel reports but not PDF still has the screen.
        feature: ['reports_pdf', 'reports_excel', 'reports_ppt'],
      },
      { to: '/app/usage', label: 'Usage & Billing', icon: Gauge, phase: 29 },
      { to: '/app/invoices', label: 'Invoices', icon: CreditCard, phase: 9 },
    ],
  },
  {
    section: 'Account',
    items: [
      { to: '/app/team', label: 'Team', icon: Users, phase: 12 },
      { to: '/app/notifications', label: 'Notifications', icon: Bell, phase: 11 },
      { to: '/app/support', label: 'Support', icon: LifeBuoy, phase: 31 },
      { to: '/app/settings', label: 'Settings', icon: Settings, phase: 12 },
    ],
  },
];

export const docsNav = [
  {
    section: 'Start here',
    items: [
      { to: '/docs', label: 'Getting Started', icon: BookOpen, phase: 27, end: true },
      { to: '/docs/authentication', label: 'Authentication', icon: KeyRound, phase: 27 },
      { to: '/docs/sdks', label: 'SDK Install', icon: Blocks, phase: 26 },
    ],
  },
  {
    section: 'Reference',
    items: [
      { to: '/docs/endpoints', label: 'Core Endpoints', icon: Braces, phase: 27 },
      { to: '/docs/training', label: 'Training API', icon: Bot, phase: 27 },
      { to: '/docs/webhooks', label: 'Webhooks', icon: Bell, phase: 27 },
      { to: '/docs/limits', label: 'Rate Limits & Errors', icon: Shield, phase: 27 },
      { to: '/docs/changelog', label: 'Changelog', icon: FileText, phase: 27 },
    ],
  },
];
