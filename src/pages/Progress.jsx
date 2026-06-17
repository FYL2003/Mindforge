import React, { useMemo } from 'react';
import { db } from '@/lib/db';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, BookOpen, Clock, Target, Brain } from 'lucide-react';
import { format, subDays, isSameDay } from 'date-fns';
import StreakCalendar from '@/components/progress/StreakCalendar';
import { getCardStatus } from '@/lib/spacedRepetition';

// SVG presentation attributes (fill/stroke) can't resolve `var(--x)` — Recharts
// renders them as SVG, so we read the computed values and build real hsl() strings.
function useChartColors() {
  return useMemo(() => {
    const root = getComputedStyle(document.documentElement);
    const v = (name) => `hsl(${root.getPropertyValue(name).trim()})`;
    return {
      primary: v('--primary'),
      mutedForeground: v('--muted-foreground'),
      accent: v('--accent'),
      border: v('--border'),
      card: v('--card'),
    };
  }, []);
}

export default function Progress() {
  const colors = useChartColors();
  const { data: cards = [] } = useQuery({
    queryKey: ['cards'],
    queryFn: () => db.Flashcard.list('-created_date', 500),
  });
  const { data: sessions = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => db.StudySession.list('-created_date', 200),
  });

  const weeklyData = Array.from({ length: 7 }, (_, i) => {
    const day = subDays(new Date(), 6 - i);
    const daySessions = sessions.filter((s) =>
      isSameDay(new Date(s.session_date || s.created_date), day)
    );
    return {
      name: format(day, 'EEE'),
      cards: daySessions.reduce((sum, s) => sum + (s.cards_studied || 0), 0),
      minutes: Math.round(daySessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0) / 60),
    };
  });

  const statusCounts = {
    new: cards.filter((c) => getCardStatus(c) === 'new').length,
    due: cards.filter((c) => getCardStatus(c) === 'due').length,
    learned: cards.filter((c) => getCardStatus(c) === 'learned').length,
  };
  const pieData = [
    { name: 'New', value: statusCounts.new, color: colors.mutedForeground },
    { name: 'Due', value: statusCounts.due, color: colors.accent },
    { name: 'Learned', value: statusCounts.learned, color: 'hsl(160, 60%, 45%)' },
  ].filter((d) => d.value > 0);

  const totalStudied = sessions.reduce((sum, s) => sum + (s.cards_studied || 0), 0);
  const totalTime = Math.round(
    sessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0) / 60
  );
  const validSessions = sessions.filter((s) => (s.cards_studied || 0) > 0);
  const avgAccuracy =
    validSessions.length > 0
      ? Math.round(
          validSessions.reduce(
            (sum, s) => sum + ((s.correct_answers || 0) / s.cards_studied) * 100,
            0
          ) / validSessions.length
        ) || 0
      : 0;

  const stats = [
    { label: 'Total Cards', value: cards.length, icon: BookOpen },
    { label: 'Cards Reviewed', value: totalStudied, icon: Target },
    { label: 'Study Time', value: `${totalTime}m`, icon: Clock },
    { label: 'Avg. Accuracy', value: `${avgAccuracy}%`, icon: Brain },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-display font-bold tracking-tight">Progress</h1>
        <p className="text-muted-foreground mt-1">Track your learning journey</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="bg-card rounded-2xl border border-border/50 p-5"
          >
            <stat.icon className="w-5 h-5 text-primary mb-3" />
            <p className="text-2xl font-display font-bold">{stat.value}</p>
            <p className="text-sm text-muted-foreground">{stat.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-card rounded-2xl border border-border/50 p-6">
          <h2 className="font-heading font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            Weekly Activity
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData}>
                <CartesianGrid strokeDasharray="3 3" stroke={colors.border} />
                <XAxis dataKey="name" stroke={colors.mutedForeground} fontSize={12} />
                <YAxis stroke={colors.mutedForeground} fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: colors.card,
                    border: `1px solid ${colors.border}`,
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="cards" fill={colors.primary} radius={[6, 6, 0, 0]} name="Cards Studied" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border/50 p-6">
          <h2 className="font-heading font-semibold mb-4">Card Status</h2>
          {pieData.length > 0 ? (
            <>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={4} dataKey="value">
                      {pieData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: colors.card, border: `1px solid ${colors.border}`, borderRadius: '12px', fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-center gap-4 mt-2">
                {pieData.map((d) => (
                  <div key={d.name} className="flex items-center gap-1.5 text-xs">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                    <span className="text-muted-foreground">{d.name} ({d.value})</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-center text-muted-foreground py-12">No cards yet</p>
          )}
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border/50 p-6">
        <h2 className="font-heading font-semibold mb-4">Study Streak</h2>
        {/* Constrain width so cells stay compact (grid-cols-8 + aspect-square
            would otherwise balloon in this full-width card). */}
        <div className="max-w-sm">
          <StreakCalendar sessions={sessions} />
        </div>
      </div>
    </div>
  );
}
