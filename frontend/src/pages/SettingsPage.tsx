import { BackendStatusCard } from "../components/BackendStatusCard";
import { ProjectTeamSection } from "../components/dashboard/ProjectTeamSection";
import { PageContainer, SectionHeader } from "../components/ui";
import type { UseHealthCheckResult } from "../hooks/useHealthCheck";
import { API_CONFIG } from "../services/api";

interface SettingsPageProps {
  health: UseHealthCheckResult;
}

export function SettingsPage({ health }: SettingsPageProps) {
  return (
    <PageContainer maxWidthClassName="max-w-4xl">
      <BackendStatusCard health={health} />

      <section
        aria-label="Frontend Environment Configuration"
        className="rounded-xl border border-border-subtle bg-surface-white p-6 shadow-[var(--sw-shadow-sm)]"
      >
        <SectionHeader
          title="Platform Configuration"
          subtitle="Backend API connection settings and operational constraints."
        />

        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border-subtle bg-surface-gray p-3.5">
            <dt className="text-xs text-text-secondary">API Base URL</dt>
            <dd className="mt-1 font-mono text-xs font-semibold text-brand-orange">
              {API_CONFIG.baseUrl}
            </dd>
          </div>
          <div className="rounded-lg border border-border-subtle bg-surface-gray p-3.5">
            <dt className="text-xs text-text-secondary">API Prefix</dt>
            <dd className="mt-1 font-mono text-xs font-semibold text-[#167C8B]">
              {API_CONFIG.prefix}
            </dd>
          </div>
          <div className="rounded-lg border border-soft-orange-border bg-soft-orange/60 p-3.5">
            <dt className="text-xs text-text-secondary">
              Operational Constraint
            </dt>
            <dd className="mt-1 text-xs font-semibold text-text-main">
              1 active delivery task per robot
            </dd>
          </div>
          <div className="rounded-lg border border-soft-cyan-border bg-soft-cyan/60 p-3.5">
            <dt className="text-xs text-text-secondary">Simulation Engine</dt>
            <dd className="mt-1 text-xs font-semibold text-text-main">
              FastAPI coordinated simulation
            </dd>
          </div>
        </dl>
      </section>

      <ProjectTeamSection />
    </PageContainer>
  );
}
