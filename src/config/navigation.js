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
  Globe,
  Palette,
  ClipboardList,
  Megaphone,
  Mic,
  PhoneCall,
  PhoneOutgoing,
  SlidersHorizontal,
  BadgeIndianRupee,
  Bell,
  Blocks,
  Bot,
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
  GraduationCap,
  Sparkles,
  Tags,
  UserCog,
  Users,
  Workflow,
  BarChart3,
} from 'lucide-react';

export const adminNav = [
  {
    section: 'Business',
    items: [
      {
        to: '/admin',
        label: 'Overview',
        icon: LayoutDashboard,
        phase: 3,
        end: true,
        permission: 'dashboard:read',
      },
      { to: '/admin/leads', label: 'Leads & Onboarding', icon: Sparkles, phase: 3, permission: 'leads:read' },
      {
        to: '/admin/contracts',
        label: 'Contracts',
        icon: FileSignature,
        phase: 4,
        permission: 'contracts:read',
      },
      { to: '/admin/plans', label: 'Plans & Pricing', icon: Tags, phase: 5, permission: 'plans:read' },
    ],
  },
  {
    section: 'Customers',
    items: [
      {
        to: '/admin/customers',
        label: 'Customer Directory',
        icon: Building2,
        phase: 6,
        permission: 'customers:read',
      },
      { to: '/admin/calling', label: 'Calling Agents', icon: PhoneCall, phase: 44, permission: 'calling:read' },
      {
        to: '/admin/tickets',
        label: 'Support Tickets',
        icon: LifeBuoy,
        phase: 31,
        permission: 'tickets:read',
      },
    ],
  },
  {
    section: 'Money',
    items: [
      {
        to: '/admin/payments',
        label: 'Payments & Invoices',
        icon: Receipt,
        phase: 9,
        permission: 'invoices:read',
      },
      {
        to: '/admin/revenue',
        label: 'Revenue Dashboard',
        icon: BadgeIndianRupee,
        phase: 9,
        permission: 'revenue:read',
      },
      { to: '/admin/usage', label: 'Usage & AI Cost', icon: Activity, phase: 29, permission: 'usage:read' },
      { to: '/admin/platform-usage', label: 'Platform Usage', icon: BarChart3, phase: 48, permission: 'usage:read' },
      { to: '/admin/quota-requests', label: 'Limit Requests', icon: Gauge, phase: 48, permission: 'customers:read' },
    ],
  },
  {
    section: 'Communications',
    items: [
      {
        to: '/admin/notifications',
        label: 'Notification Center',
        icon: Bell,
        phase: 11,
        permission: 'notifications:read',
      },
      {
        to: '/admin/email-templates',
        label: 'Email Templates',
        icon: Mail,
        phase: 10,
        permission: 'emails:read',
      },
    ],
  },
  {
    section: 'Platform',
    items: [
      { to: '/admin/staff', label: 'Staff', icon: UserCog, phase: 36, permission: 'staff:read' },
      {
        to: '/admin/roles',
        label: 'Roles & Permissions',
        icon: KeyRound,
        phase: 40,
        permission: 'roles:read',
      },
      {
        to: '/admin/audit',
        label: 'Security & Audit Log',
        icon: Shield,
        phase: 36,
        permission: 'audit:read',
      },
      {
        to: '/admin/site',
        label: 'Site Configuration',
        icon: Globe,
        phase: 41,
        permission: 'site:manage',
      },
      {
        to: '/admin/settings',
        label: 'System Settings',
        icon: Settings,
        phase: 36,
        permission: 'system:read',
      },
      { to: '/admin/design-system', label: 'Design System', icon: Palette, phase: 34 },
    ],
  },
];

// Phase 40.5: each screen names the workspace permission it needs
// (backend src/config/tenant-access.js); Notifications and Settings are open.
export const tenantNav = [
  {
    section: 'Overview',
    items: [
      {
        to: '/app',
        label: 'Dashboard',
        icon: LayoutDashboard,
        phase: 12,
        end: true,
        permission: 'workspace:read',
      },
    ],
  },
  {
    // Phase 38 — talking to customers on the connected channels.
    section: 'Engage',
    items: [
      { to: '/app/inbox', label: 'Inbox', icon: Inbox, phase: 39, permission: 'inbox:read' },
      { to: '/app/bots', label: 'Bots', icon: Workflow, phase: 38, permission: 'bots:read' },
      { to: '/app/calling', label: 'Calling Agent', icon: PhoneCall, phase: 44, permission: 'calling:read' },
    ],
  },
  {
    section: 'Train',
    items: [
      { to: '/app/agents', label: 'My AI Agents', icon: Bot, phase: 40, permission: 'agents:read' },
      {
        to: '/app/training',
        label: 'Training Studio',
        icon: GraduationCap,
        phase: 13,
        permission: 'answers:read',
      },
      {
        to: '/app/knowledge',
        label: 'Data Sources',
        icon: Database,
        phase: 13,
        permission: 'knowledge:read',
      },
    ],
  },
  {
    section: 'Deploy',
    items: [
      {
        to: '/app/integrations',
        label: 'Integrations',
        icon: Blocks,
        phase: 22,
        permission: 'integrations:read',
      },
      {
        to: '/app/playground',
        label: 'Playground',
        icon: MessageSquare,
        phase: 20,
        permission: 'playground:use',
      },
      {
        to: '/app/api-keys',
        label: 'API Keys & SDK',
        icon: KeyRound,
        phase: 26,
        feature: 'api_access',
        permission: 'api_keys:read',
      },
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
        permission: 'reports:read',
      },
      { to: '/app/usage', label: 'Usage & Billing', icon: Gauge, phase: 29, permission: 'workspace:read' },
      { to: '/app/invoices', label: 'Invoices', icon: CreditCard, phase: 9, permission: 'billing:read' },
    ],
  },
  {
    section: 'Account',
    items: [
      { to: '/app/team', label: 'Team', icon: Users, phase: 12, permission: 'team:read' },
      { to: '/app/notifications', label: 'Notifications', icon: Bell, phase: 11 },
      { to: '/app/support', label: 'Support', icon: LifeBuoy, phase: 31, permission: 'support:read' },
      { to: '/app/settings', label: 'Settings', icon: Settings, phase: 12 },
    ],
  },
];

/**
 * 2026-12-21: the calling agent is its own console, the way a cloud provider
 * gives each service one: opening it swaps the whole sidebar, and one link at
 * the top goes back to the workspace.
 */
export const callingNav = [
  {
    section: 'Monitor',
    items: [
      {
        to: '/app/calling',
        label: 'Calling Agent',
        icon: LayoutDashboard,
        phase: 44,
        end: true,
        permission: 'calling:read',
      },
      { to: '/app/calling/calls', label: 'Calls', icon: ClipboardList, phase: 44, permission: 'calling:read' },
    ],
  },
  {
    section: 'Set up',
    items: [
      {
        to: '/app/calling/setup',
        label: 'Voice & Script',
        icon: SlidersHorizontal,
        phase: 44,
        permission: 'calling:read',
      },
      {
        to: '/app/calling/training',
        label: 'Training Centre',
        icon: GraduationCap,
        phase: 44,
        permission: 'answers:read',
      },
      { to: '/app/calling/test', label: 'Test Call', icon: Mic, phase: 44, permission: 'calling:operate' },
      {
        to: '/app/calling/phone',
        label: 'Phone & Go Live',
        icon: PhoneOutgoing,
        phase: 44,
        permission: 'calling:read',
      },
    ],
  },
  {
    section: 'Call people',
    items: [
      {
        to: '/app/calling/campaigns',
        label: 'Campaigns',
        icon: Megaphone,
        phase: 44,
        permission: 'calling:read',
      },
    ],
  },
];

// Developer documentation has its own nested catalogue in docs-catalog.js.
