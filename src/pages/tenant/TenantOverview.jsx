import { PhasePlaceholder } from '@/components/PhasePlaceholder.jsx';

export function TenantOverview() {
  return (
    <PhasePlaceholder
      title="Workspace Overview"
      phase={12}
      description="Agent health, conversation volume, quota consumption and training status for your workspace."
      modules={[
        '12.02 Overview KPIs wired to real usage data',
        '12.05 Plan-aware gating from the Phase 5 feature flags',
        '13.07 Ingestion status of your data sources',
        '20.07 Conversation quality ratings',
        '29.06 Messages used against your plan quota',
      ]}
    />
  );
}
