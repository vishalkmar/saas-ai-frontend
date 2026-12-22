import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { ErrorBoundary } from '@/components/ErrorBoundary.jsx';
import { PhasePlaceholder } from '@/components/PhasePlaceholder.jsx';
import { ProtectedRoute } from '@/components/ProtectedRoute.jsx';
import { LoadingState } from '@/components/ui/states.jsx';
import { adminNav, callingNav, tenantNav } from '@/config/navigation.js';
import { ConsoleLayout } from '@/layouts/ConsoleLayout.jsx';
import { MarketingLayout } from '@/layouts/MarketingLayout.jsx';
import { REALM } from '@/lib/realms.js';
import { ChangePasswordPage } from '@/pages/auth/ChangePasswordPage.jsx';
import { ForgotPasswordPage, ResetPasswordPage } from '@/pages/auth/ForgotPasswordPage.jsx';
import { LoginPage } from '@/pages/auth/LoginPage.jsx';
import { ContactPage } from '@/pages/marketing/ContactPage.jsx';
import { LandingPage } from '@/pages/marketing/LandingPage.jsx';
import { PricingPage } from '@/pages/marketing/PricingPage.jsx';
import { StatusPage } from '@/pages/marketing/StatusPage.jsx';
import { NotFoundPage } from '@/pages/NotFoundPage.jsx';

/**
 * Route trees are code-split at the surface boundary: a prospect reading the
 * marketing site never downloads the Admin Console, and a tenant never
 * downloads admin screens at all.
 */
const AdminOverview = lazy(() =>
  import('@/pages/admin/AdminOverview.jsx').then((m) => ({ default: m.AdminOverview })),
);
const TenantOverview = lazy(() =>
  import('@/pages/tenant/TenantOverview.jsx').then((m) => ({ default: m.TenantOverview })),
);
const DocsHome = lazy(() => import('@/pages/docs/DocsHome.jsx').then((m) => ({ default: m.DocsHome })));
const DocsLayout = lazy(() => import('@/layouts/DocsLayout.jsx').then((m) => ({ default: m.DocsLayout })));
const Guide = lazy(() => import('@/pages/docs/Guide.jsx').then((m) => ({ default: m.Guide })));
const Authentication = lazy(() =>
  import('@/pages/docs/Authentication.jsx').then((m) => ({ default: m.Authentication })),
);
const SdkInstall = lazy(() => import('@/pages/docs/SdkInstall.jsx').then((m) => ({ default: m.SdkInstall })));
const Endpoints = lazy(() => import('@/pages/docs/Endpoints.jsx').then((m) => ({ default: m.Endpoints })));
const Training = lazy(() => import('@/pages/docs/Training.jsx').then((m) => ({ default: m.Training })));
const Webhooks = lazy(() => import('@/pages/docs/Webhooks.jsx').then((m) => ({ default: m.Webhooks })));
const Limits = lazy(() => import('@/pages/docs/Limits.jsx').then((m) => ({ default: m.Limits })));
const Changelog = lazy(() => import('@/pages/docs/Changelog.jsx').then((m) => ({ default: m.Changelog })));
const LeadsPipeline = lazy(() =>
  import('@/pages/admin/LeadsPipeline.jsx').then((m) => ({ default: m.LeadsPipeline })),
);
const LeadDetail = lazy(() =>
  import('@/pages/admin/LeadDetail.jsx').then((m) => ({ default: m.LeadDetail })),
);
const ContractsList = lazy(() =>
  import('@/pages/admin/ContractsList.jsx').then((m) => ({ default: m.ContractsList })),
);
const CustomerDirectory = lazy(() =>
  import('@/pages/admin/CustomerDirectory.jsx').then((m) => ({ default: m.CustomerDirectory })),
);
const CustomerDetail = lazy(() =>
  import('@/pages/admin/CustomerDetail.jsx').then((m) => ({ default: m.CustomerDetail })),
);
const PlansConfig = lazy(() =>
  import('@/pages/admin/PlansConfig.jsx').then((m) => ({ default: m.PlansConfig })),
);
const PaymentsInvoices = lazy(() =>
  import('@/pages/admin/PaymentsInvoices.jsx').then((m) => ({ default: m.PaymentsInvoices })),
);
const NotificationCenter = lazy(() =>
  import('@/pages/admin/NotificationCenter.jsx').then((m) => ({ default: m.NotificationCenter })),
);
const NotificationsPage = lazy(() =>
  import('@/pages/NotificationsPage.jsx').then((m) => ({ default: m.NotificationsPage })),
);
const EmailTemplates = lazy(() =>
  import('@/pages/admin/EmailTemplates.jsx').then((m) => ({ default: m.EmailTemplates })),
);
const RevenueDashboard = lazy(() =>
  import('@/pages/admin/RevenueDashboard.jsx').then((m) => ({ default: m.RevenueDashboard })),
);
const WorkspaceSettings = lazy(() =>
  import('@/pages/tenant/WorkspaceSettings.jsx').then((m) => ({ default: m.WorkspaceSettings })),
);
const TeamPage = lazy(() => import('@/pages/tenant/TeamPage.jsx').then((m) => ({ default: m.TeamPage })));
const TeamRolesPage = lazy(() =>
  import('@/pages/tenant/TeamRolesPages.jsx').then((m) => ({ default: m.TeamRolesPage })),
);
const TeamRoleEditor = lazy(() =>
  import('@/pages/tenant/TeamRolesPages.jsx').then((m) => ({ default: m.TeamRoleEditor })),
);
const TeamMemberPage = lazy(() =>
  import('@/pages/tenant/TeamRolesPages.jsx').then((m) => ({ default: m.TeamMemberPage })),
);
const IntegrationsHub = lazy(() =>
  import('@/pages/tenant/IntegrationsHub.jsx').then((m) => ({ default: m.IntegrationsHub })),
);
const UsagePage = lazy(() => import('@/pages/tenant/UsagePage.jsx').then((m) => ({ default: m.UsagePage })));
const UsageCostMonitor = lazy(() =>
  import('@/pages/admin/UsageCostMonitor.jsx').then((m) => ({ default: m.UsageCostMonitor })),
);
const SupportPage = lazy(() =>
  import('@/pages/tenant/SupportPage.jsx').then((m) => ({ default: m.SupportPage })),
);
const TicketPage = lazy(() =>
  import('@/pages/tenant/TicketPage.jsx').then((m) => ({ default: m.TicketPage })),
);
const TicketQueue = lazy(() =>
  import('@/pages/admin/TicketQueue.jsx').then((m) => ({ default: m.TicketQueue })),
);
const TicketDetail = lazy(() =>
  import('@/pages/admin/TicketDetail.jsx').then((m) => ({ default: m.TicketDetail })),
);
const ReportsPage = lazy(() =>
  import('@/pages/tenant/ReportsPage.jsx').then((m) => ({ default: m.ReportsPage })),
);
const ApiKeysPage = lazy(() =>
  import('@/pages/tenant/ApiKeysPage.jsx').then((m) => ({ default: m.ApiKeysPage })),
);
const Playground = lazy(() =>
  import('@/pages/tenant/Playground.jsx').then((m) => ({ default: m.Playground })),
);
const AgentsPage = lazy(() =>
  import('@/pages/tenant/AgentsPage.jsx').then((m) => ({ default: m.AgentsPage })),
);
const TrainingStudio = lazy(() =>
  import('@/pages/tenant/TrainingStudio.jsx').then((m) => ({ default: m.TrainingStudio })),
);
const KnowledgePage = lazy(() =>
  import('@/pages/tenant/KnowledgePage.jsx').then((m) => ({ default: m.KnowledgePage })),
);
const InboxPage = lazy(() => import('@/pages/tenant/InboxPage.jsx').then((m) => ({ default: m.InboxPage })));
const BotsPage = lazy(() => import('@/pages/tenant/BotsPage.jsx').then((m) => ({ default: m.BotsPage })));
// The editor carries the canvas library; split from the list so the list stays light.
const BotEditor = lazy(() => import('@/pages/tenant/BotEditor.jsx').then((m) => ({ default: m.BotEditor })));
const InvoicesPage = lazy(() =>
  import('@/pages/tenant/InvoicesPage.jsx').then((m) => ({ default: m.InvoicesPage })),
);
const ContractDetail = lazy(() =>
  import('@/pages/admin/ContractDetail.jsx').then((m) => ({ default: m.ContractDetail })),
);
const StaffPage = lazy(() => import('@/pages/admin/StaffPage.jsx').then((m) => ({ default: m.StaffPage })));
const AccountSecurityPage = lazy(() =>
  import('@/pages/admin/AccountSecurityPage.jsx').then((m) => ({ default: m.AccountSecurityPage })),
);
const StaffDetail = lazy(() =>
  import('@/pages/admin/StaffDetail.jsx').then((m) => ({ default: m.StaffDetail })),
);
const RolesPage = lazy(() => import('@/pages/admin/RolesPage.jsx').then((m) => ({ default: m.RolesPage })));
const RoleEditor = lazy(() =>
  import('@/pages/admin/RoleEditor.jsx').then((m) => ({ default: m.RoleEditor })),
);
const AuditLogPage = lazy(() =>
  import('@/pages/admin/AuditLogPage.jsx').then((m) => ({ default: m.AuditLogPage })),
);
const SiteConfigPage = lazy(() =>
  import('@/pages/admin/SiteConfigPage.jsx').then((m) => ({ default: m.SiteConfigPage })),
);
const LegalPage = lazy(() =>
  import('@/pages/marketing/LegalPage.jsx').then((m) => ({ default: m.LegalPage })),
);
const SystemSettingsPage = lazy(() =>
  import('@/pages/admin/SystemSettingsPage.jsx').then((m) => ({ default: m.SystemSettingsPage })),
);
const DesignSystem = lazy(() =>
  import('@/pages/admin/DesignSystem.jsx').then((m) => ({ default: m.DesignSystem })),
);
const CallingDashboard = lazy(() =>
  import('@/pages/calling/CallingDashboard.jsx').then((m) => ({ default: m.CallingDashboard })),
);
const CallsPage = lazy(() =>
  import('@/pages/calling/CallsPage.jsx').then((m) => ({ default: m.CallsPage })),
);
const CallingSetup = lazy(() =>
  import('@/pages/calling/CallingSetup.jsx').then((m) => ({ default: m.CallingSetup })),
);
const CallingTraining = lazy(() =>
  import('@/pages/calling/CallingTraining.jsx').then((m) => ({ default: m.CallingTraining })),
);
const CallingTest = lazy(() =>
  import('@/pages/calling/CallingTest.jsx').then((m) => ({ default: m.CallingTest })),
);
const CallingPhone = lazy(() =>
  import('@/pages/calling/CallingPhone.jsx').then((m) => ({ default: m.CallingPhone })),
);
const CampaignsPage = lazy(() =>
  import('@/pages/calling/CampaignsPage.jsx').then((m) => ({ default: m.CampaignsPage })),
);
const CampaignDetail = lazy(() =>
  import('@/pages/calling/CampaignDetail.jsx').then((m) => ({ default: m.CampaignDetail })),
);
const AdminCallingPage = lazy(() =>
  import('@/pages/admin/AdminCallingPage.jsx').then((m) => ({ default: m.AdminCallingPage })),
);
const SignContractPage = lazy(() =>
  import('@/pages/public/SignContractPage.jsx').then((m) => ({ default: m.SignContractPage })),
);

/** Turns a nav entry into a placeholder route until its phase builds it. */
function placeholderRoutes(nav, { skip = [] } = {}) {
  return nav
    .flatMap((group) => group.items)
    .filter((item) => !skip.includes(item.to))
    .map((item) => (
      <Route
        key={item.to}
        path={item.to.replace(/^\/(admin|app|docs)\/?/, '')}
        element={
          <PhasePlaceholder
            title={item.label}
            phase={item.phase}
            description={`This screen is delivered in Phase ${item.phase} of the build plan. The navigation, layout, routing and authentication around it are already in place.`}
          />
        }
      />
    ));
}

export function App() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
    <Suspense fallback={<LoadingState className="min-h-dvh" />}>
      <Routes>
        {/* ---------------- Marketing / public ---------------- */}
        <Route element={<MarketingLayout />}>
          <Route index element={<LandingPage />} />
          {/* Phase 41: the legal pages written on Site Configuration. */}
          <Route path="privacy" element={<LegalPage slug="privacy" />} />
          <Route path="terms" element={<LegalPage slug="terms" />} />
          <Route path="refund" element={<LegalPage slug="refund" />} />
          <Route path="status" element={<StatusPage />} />
          {/* Reads the same source the Admin config writes — the site cannot
              advertise a feature the plan does not grant. */}
          <Route path="pricing" element={<PricingPage />} />
          <Route path="product" element={<Navigate to="/#features" replace />} />
          {/* The only way an account can begin — posts into the Lead pipeline. */}
          <Route path="contact" element={<ContactPage />} />
        </Route>

        {/* ---------------- Auth (public, outside every shell) ---------------- */}
        <Route path="login" element={<LoginPage realm={REALM.TENANT} />} />
        <Route path="forgot-password" element={<ForgotPasswordPage realm={REALM.TENANT} />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        {/* Where the activation email lands. Same single-use-token flow as a
            reset — a new customer setting their first password. */}
        <Route path="set-password" element={<ResetPasswordPage />} />
        <Route path="admin/login" element={<LoginPage realm={REALM.ADMIN} />} />
        <Route path="admin/forgot-password" element={<ForgotPasswordPage realm={REALM.ADMIN} />} />
        <Route path="admin/reset-password" element={<ResetPasswordPage />} />

        {/* Customer-facing signing link. Unauthenticated: the recipient is a
            prospect with no account, and the token in the URL is the credential. */}
        <Route path="contracts/sign/:token" element={<SignContractPage />} />

        {/* ---------------- Admin Console (staff only) ---------------- */}
        <Route element={<ProtectedRoute realm={REALM.ADMIN} />}>
          {/* Outside the console layout: with a temporary password, the
              layout's own requests are all refused (Phase 40.3). */}
          <Route path="admin/change-password" element={<ChangePasswordPage />} />
          <Route
            path="admin"
            element={
              <ConsoleLayout nav={adminNav} brand="Agent Platform" realm="Admin Console" homeTo="/admin" />
            }
          >
            <Route index element={<AdminOverview />} />
            <Route path="leads" element={<LeadsPipeline />} />
            <Route path="leads/:id" element={<LeadDetail />} />
            <Route path="contracts" element={<ContractsList />} />
            <Route path="contracts/:id" element={<ContractDetail />} />
            <Route path="plans" element={<PlansConfig />} />
            <Route path="customers" element={<CustomerDirectory />} />
            <Route path="customers/:id" element={<CustomerDetail />} />
            <Route path="payments" element={<PaymentsInvoices />} />
            <Route path="revenue" element={<RevenueDashboard />} />
            <Route path="usage" element={<UsageCostMonitor />} />
            <Route path="tickets" element={<TicketQueue />} />
            <Route path="tickets/:id" element={<TicketDetail />} />
            <Route path="email-templates" element={<EmailTemplates />} />
            {/* Two different screens, deliberately: the Center sets the system
                default, `notifications` is this admin's own inbox. */}
            <Route path="notifications" element={<NotificationCenter />} />
            <Route path="my-notifications" element={<NotificationsPage />} />
            <Route path="design-system" element={<DesignSystem />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="staff/:id" element={<StaffDetail />} />
            <Route path="account" element={<AccountSecurityPage />} />
            <Route path="roles" element={<RolesPage />} />
            <Route path="roles/new" element={<RoleEditor />} />
            <Route path="roles/:id" element={<RoleEditor />} />
            <Route path="audit" element={<AuditLogPage />} />
            <Route path="settings" element={<SystemSettingsPage />} />
            <Route path="site" element={<SiteConfigPage />} />
            <Route path="calling" element={<AdminCallingPage />} />
            {placeholderRoutes(adminNav, {
              skip: [
                '/admin',
                '/admin/leads',
                '/admin/contracts',
                '/admin/plans',
                '/admin/customers',
                '/admin/payments',
                '/admin/revenue',
                '/admin/usage',
                '/admin/tickets',
                '/admin/email-templates',
                '/admin/notifications',
                '/admin/design-system',
                '/admin/staff',
                '/admin/roles',
                '/admin/audit',
                '/admin/settings',
                '/admin/site',
                '/admin/calling',
              ],
            })}
          </Route>
        </Route>

        {/* ---------------- Tenant Dashboard (customers only) ---------------- */}
        <Route element={<ProtectedRoute realm={REALM.TENANT} />}>
          {/* Phase 40.8: outside the layout, like the console's. */}
          <Route path="app/change-password" element={<ChangePasswordPage />} />
          <Route
            path="app"
            element={<ConsoleLayout nav={tenantNav} brand="Your workspace" realm="Dashboard" homeTo="/app" />}
          >
            <Route index element={<TenantOverview />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="settings" element={<WorkspaceSettings />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="team/roles" element={<TeamRolesPage />} />
            <Route path="team/roles/new" element={<TeamRoleEditor />} />
            <Route path="team/roles/:id" element={<TeamRoleEditor />} />
            <Route path="team/:id" element={<TeamMemberPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="agents" element={<AgentsPage />} />
            <Route path="training" element={<TrainingStudio />} />
            <Route path="knowledge" element={<KnowledgePage />} />
            {/* Tabs of Training Studio since 2026-11-18; old links still land there. */}
            <Route path="answers" element={<Navigate to="/app/training?tab=answers" replace />} />
            <Route path="live-apis" element={<Navigate to="/app/training?tab=live-apis" replace />} />
            <Route path="persona" element={<Navigate to="/app/training?tab=prompt" replace />} />
            <Route path="playground" element={<Playground />} />
            <Route path="integrations" element={<IntegrationsHub />} />
            <Route path="api-keys" element={<ApiKeysPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="usage" element={<UsagePage />} />
            <Route path="support" element={<SupportPage />} />
            <Route path="support/:id" element={<TicketPage />} />
            <Route path="inbox" element={<InboxPage />} />
            <Route path="bots" element={<BotsPage />} />
            <Route path="bots/:id" element={<BotEditor />} />
            <Route path="account" element={<AccountSecurityPage />} />
            {placeholderRoutes(tenantNav, {
              skip: [
                '/app',
                '/app/inbox',
                '/app/bots',
                '/app/calling',
                '/app/invoices',
                '/app/notifications',
                '/app/settings',
                '/app/team',
                '/app/training',
                '/app/knowledge',
                '/app/answers',
                '/app/live-apis',
                '/app/persona',
                '/app/playground',
                '/app/integrations',
                '/app/api-keys',
                '/app/reports',
                '/app/usage',
                '/app/support',
              ],
            })}
          </Route>

          {/* 2026-12-21: the calling agent's own console. Same sign-in and
              header, its own sidebar. */}
          <Route
            path="app"
            element={
              <ConsoleLayout
                nav={callingNav}
                brand="Calling Agent"
                realm="Calling console"
                homeTo="/app/calling"
                switchTo={{ to: '/app', label: 'Chat AI workspace' }}
              />
            }
          >
            <Route path="calling" element={<CallingDashboard />} />
            <Route path="calling/calls" element={<CallsPage />} />
            <Route path="calling/setup" element={<CallingSetup />} />
            <Route path="calling/training" element={<CallingTraining />} />
            <Route path="calling/test" element={<CallingTest />} />
            <Route path="calling/phone" element={<CallingPhone />} />
            <Route path="calling/campaigns" element={<CampaignsPage />} />
            <Route path="calling/campaigns/:id" element={<CampaignDetail />} />
          </Route>
        </Route>

        {/* ---------------- Developer docs (public) ---------------- */}
        <Route
          path="docs"
          element={<DocsLayout />}
        >
          <Route index element={<DocsHome />} />
          <Route path="authentication" element={<Authentication />} />
          <Route path="sdks" element={<SdkInstall />} />
          <Route path="endpoints" element={<Endpoints />} />
          <Route path="training" element={<Training />} />
          <Route path="webhooks" element={<Webhooks />} />
          <Route path="limits" element={<Limits />} />
          <Route path="changelog" element={<Changelog />} />
          <Route path=":guide" element={<Guide />} />
        </Route>

        <Route path="/index.html" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
    </ErrorBoundary>
  );
}
