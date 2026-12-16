import { GraduationCap, Users } from "lucide-react";
import {
  PROJECT_SUPERVISOR,
  PROJECT_TEAM_MEMBERS,
} from "../../data/demoData";
import { SectionHeader } from "../ui";

export function ProjectTeamSection() {
  return (
    <div className="space-y-5">
      <section
        aria-label="Project Team"
        className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]"
      >
        <SectionHeader
          eyebrow="SwarmWare AI Contributors"
          title="Project Team"
          subtitle="Core contributors behind the SwarmWare AI multi-robot warehouse simulation platform."
          actions={
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-soft-cyan-border bg-soft-cyan text-[#167C8B]">
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
          }
        />

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {PROJECT_TEAM_MEMBERS.map((member) => {
            const isOrange = member.accent === "orange";
            return (
              <article
                key={member.id}
                className="flex min-w-0 items-center gap-3.5 rounded-xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-xs)] transition-shadow duration-150 hover:shadow-[var(--sw-shadow-sm)]"
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border font-mono text-sm font-bold ${
                    isOrange
                      ? "border-soft-orange-border bg-soft-orange text-brand-orange"
                      : "border-soft-cyan-border bg-soft-cyan text-[#167C8B]"
                  }`}
                  aria-hidden="true"
                >
                  {member.initials}
                </div>

                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-text-main">
                    {member.name}
                  </h3>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className={`h-1.5 w-6 rounded-full ${
                        isOrange ? "bg-brand-orange" : "bg-brand-cyan"
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`h-1.5 w-2 rounded-full ${
                        isOrange ? "bg-brand-cyan" : "bg-brand-orange"
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section
        aria-label="Project Supervisor"
        className="rounded-xl border border-soft-cyan-border bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]"
      >
        <SectionHeader
          eyebrow="Academic guidance"
          title="Project Supervisor"
          bordered={false}
        />

        <article className="relative mt-3 overflow-hidden rounded-xl border border-border-subtle bg-surface-gray p-4 sm:p-5">
          <div
            className="absolute inset-y-0 left-0 w-1 bg-brand-orange"
            aria-hidden="true"
          />
          <div className="flex min-w-0 items-center gap-4 pl-2">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-soft-cyan-border bg-soft-cyan text-[#167C8B]">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="inline-flex rounded-md border border-soft-orange-border bg-soft-orange px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B85200]">
                {PROJECT_SUPERVISOR.role}
              </p>
              <h3 className="mt-2 text-base font-semibold text-text-main">
                {PROJECT_SUPERVISOR.name}
              </h3>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
