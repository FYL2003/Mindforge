import React from 'react';
import { format, subDays, isSameDay } from 'date-fns';

export default function StreakCalendar({ sessions }) {
  const today = new Date();
  const days = Array.from({ length: 56 }, (_, i) => subDays(today, 55 - i));

  const getIntensity = (date) => {
    const count = sessions.filter(s => {
      const sDate = new Date(s.session_date || s.created_date);
      return isSameDay(sDate, date);
    }).reduce((sum, s) => sum + (s.cards_studied || 0), 0);
    if (count === 0) return 'bg-muted';
    if (count < 5) return 'bg-primary/20';
    if (count < 15) return 'bg-primary/40';
    if (count < 30) return 'bg-primary/70';
    return 'bg-primary';
  };

  return (
    <div>
      <div className="grid grid-cols-8 gap-1.5">
        {days.map((day, i) => (
          <div
            key={i}
            className={`aspect-square rounded-sm ${getIntensity(day)} transition-colors`}
            title={`${format(day, 'MMM d')}`}
          />
        ))}
      </div>
      <div className="flex items-center justify-end gap-2 mt-3 text-xs text-muted-foreground">
        <span>Less</span>
        <div className="flex gap-1">
          <div className="w-3 h-3 rounded-sm bg-muted" />
          <div className="w-3 h-3 rounded-sm bg-primary/20" />
          <div className="w-3 h-3 rounded-sm bg-primary/40" />
          <div className="w-3 h-3 rounded-sm bg-primary/70" />
          <div className="w-3 h-3 rounded-sm bg-primary" />
        </div>
        <span>More</span>
      </div>
    </div>
  );
}
