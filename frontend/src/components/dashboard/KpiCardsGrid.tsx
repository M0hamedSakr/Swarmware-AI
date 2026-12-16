import { Activity, Bot, CheckCircle2, Clock, Cpu } from "lucide-react";
import type { Robot, WarehouseTask } from "../../types";
import { KpiCard } from "../ui";

interface KpiCardsGridProps {
  robots: Robot[];
  tasks: WarehouseTask[];
}

export function KpiCardsGrid({ robots, tasks }: KpiCardsGridProps) {
  const totalRobots = robots.length;
  const availableRobots = robots.filter((r) => r.status === "Available").length;
  const busyRobots = robots.filter((r) => r.status === "Busy").length;
  const pendingTasks = tasks.filter((t) => t.status === "Pending").length;
  const completedTasks = tasks.filter((t) => t.status === "Completed").length;

  return (
    <section aria-label="Fleet and Task KPIs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
            Operational Summary
          </h2>
        </div>
        <span className="text-xs font-medium text-text-secondary">
          Rule: 1 active task per robot
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="Total Robots"
          value={totalRobots}
          description="Registered AMR units"
          icon={Bot}
          variant="white"
          accent="orange"
        />
        <KpiCard
          label="Available Robots"
          value={availableRobots}
          description="Ready for next task"
          icon={Cpu}
          variant="soft-cyan"
          accent="cyan"
        />
        <KpiCard
          label="Busy Robots"
          value={busyRobots}
          description="One active task per busy robot"
          icon={Activity}
          variant="soft-orange"
          accent="orange"
        />
        <KpiCard
          label="Pending Tasks"
          value={pendingTasks}
          description="Queued for assignment"
          icon={Clock}
          variant="white"
          accent="orange"
        />
        <KpiCard
          label="Completed Tasks"
          value={completedTasks}
          description="Completed in this session"
          icon={CheckCircle2}
          variant="soft-cyan"
          accent="success"
        />
      </div>
    </section>
  );
}
