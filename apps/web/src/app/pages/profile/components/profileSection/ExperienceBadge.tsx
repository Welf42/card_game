import {
  Sparkles, // newbie icon
  Bookmark, // beginner icon
  BookOpen, // intermediate icon
  GraduationCap, // expert icon
  Flame, // master icon
} from "lucide-react";

export function ExperienceBadge({
  gamesPlayed,
  winRate,
}: {
  gamesPlayed: number;
  winRate: number;
  onLogout?: () => void;
}) {
  const inRange = (value: number, min: number, max: number) =>
    value >= min && value <= max;

  const levels = [
    {
      level: "Master",
      gamesRange: [300, 9999],
      winRange: [70, 100],
      textColor: "text-violet-700",
      bgColor: "bg-violet-200",
      icon: Flame,
    },
    {
      level: "Expert",
      gamesRange: [50, 299],
      winRange: [70, 100],
      textColor: "text-rose-700",
      bgColor: "bg-rose-200",
      icon: GraduationCap,
    },
    {
      level: "Intermediate",
      gamesRange: [15, 49],
      winRange: [40, 100],
      textColor: "text-amber-700",
      bgColor: "bg-amber-200",
      icon: BookOpen,
    },
    {
      level: "Beginner",
      gamesRange: [1, 14],
      winRange: [0, 100],
      textColor: "text-sky-700",
      bgColor: "bg-sky-200",
      icon: Bookmark,
    },
    {
      level: "Newbie",
      gamesRange: [0, 0],
      winRange: [0, 0],
      textColor: "text-gray-700",
      bgColor: "bg-slate-200",
      icon: Sparkles,
    },
  ];

  const match = levels.find(
    ({ gamesRange, winRange }) =>
      inRange(gamesPlayed, gamesRange[0], gamesRange[1]) &&
      inRange(winRate, winRange[0], winRange[1]),
  ) ??
    levels.find(({ winRange }) =>
      inRange(winRate, winRange[0], winRange[1]),
    ) ?? {
      level: "Master",
      textColor: "text-violet-700",
      bgColor: "bg-violet-200",
      icon: Flame,
    };

  return (
    <div
      className={`inline-flex items-center gap-[clamp(0.1rem,0.3vw,0.25rem)] rounded-full px-[clamp(0.25rem,1vw,1rem)] py-[clamp(0.05rem,0.3vw,0.4rem)] text-[clamp(0.4rem,0.9vw,0.9rem)] font-semibold uppercase ${match.bgColor} ${match.textColor}`}
    >
      <match.icon className="size-[clamp(0.5rem,1vw,1.25rem)]" />
      <p>{match.level}</p>
    </div>
  );
}

