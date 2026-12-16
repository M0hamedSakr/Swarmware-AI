export type NavPageId =
  | "overview"
  | "simulation"
  | "robots"
  | "tasks"
  | "algorithms"
  | "analytics"
  | "settings";

export interface NavItem {
  id: NavPageId;
  label: string;
  subtitle: string;
  isPlaceholder?: boolean;
}
