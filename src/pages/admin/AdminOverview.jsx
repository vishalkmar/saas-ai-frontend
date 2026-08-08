import { PhasePlaceholder } from '@/components/PhasePlaceholder.jsx';

/**
 * The Admin Console home. Real KPI tiles arrive with the modules that produce
 * the numbers — there is deliberately no mocked data here, because a dashboard
 * of invented figures is worse than an honest empty one.
 */
export function AdminOverview() {
  return (
    <PhasePlaceholder
      title="Admin Overview"
      phase={3}
      description="Pipeline health, activations, revenue and platform load at a glance. Every tile on this screen is fed by a module from a later phase, so it fills in as those land."
      modules={[
        '3.01 Lead pipeline counts by stage',
        '6.01 Tenants activated this month',
        '9.04 MRR / ARR calculation service',
        '9.05 Churn rate calculation service',
        '29.05 Platform AI cost vs revenue margin',
        '31.04 Open support tickets breaching SLA',
      ]}
    />
  );
}
