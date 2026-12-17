import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
} from "chart.js";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Filler,
  Legend
);

export const CATEGORY_COLORS: Record<string, string> = {
  Food: "#7C3AED",
  Transportation: "#0EA5E9",
  Education: "#10B981",
  Shopping: "#F59E0B",
  Entertainment: "#EC4899",
  Healthcare: "#14B8A6",
  Bills: "#6366F1",
  Others: "#64748B",
};
