import React from "react";
import {
  Activity,
  Award,
  BarChart3,
  BatteryCharging,
  Building2,
  CheckCircle2,
  Clock,
  Cloud,
  Compass,
  Cpu,
  Globe,
  Layers,
  Lock,
  LucideProps,
  Play,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  TrainFront,
  TrendingUp,
  Wifi,
  Zap,
} from "lucide-react";

export const ICON_REGISTRY: Record<string, React.FC<LucideProps>> = {
  battery: BatteryCharging,
  cpu: Cpu,
  zap: Zap,
  sparkles: Sparkles,
  shield: ShieldCheck,
  globe: Globe,
  trending_up: TrendingUp,
  smartphone: Smartphone,
  layers: Layers,
  clock: Clock,
  check: CheckCircle2,
  wifi: Wifi,
  cloud: Cloud,
  rocket: Rocket,
  compass: Compass,
  award: Award,
  bar_chart: BarChart3,
  train: TrainFront,
  building: Building2,
  sun: Sun,
  activity: Activity,
  lock: Lock,
  sliders: SlidersHorizontal,
  play: Play,
};

export function renderRegisteredIcon(
  name: string | undefined,
  props: LucideProps
): React.ReactNode {
  if (!name) return null;
  const IconComp = ICON_REGISTRY[name] ?? Sparkles;
  return <IconComp {...props} />;
}
