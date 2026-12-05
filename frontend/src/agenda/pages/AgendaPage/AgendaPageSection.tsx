import React from 'react';
import { dayLabel, WEEKDAYS } from '../AgendaPage.dayLabel';

export function AgendaPageSection({ week, bookingByDay, blockByDay, todayKey, handleDropToDate, goToDay, BlockChip, BookingChip }: { week: { start: string; end: string; days: { date: Date; key: string; }[]; }; bookingByDay: Map<string, import("@/agenda/services/agendaAttendance.service").AgendaBooking[]>; blockByDay: Map<string, import("@/agenda/services/agendaAttendance.service").AgendaBlock[]>; todayKey: string; handleDropToDate: (targetDateKey: string, bookingId: string) => Promise<void>; goToDay: (d: Date) => void; BlockChip: ({ b }: { b: import("@/agenda/services/agendaAttendance.service").AgendaBlock; }) => React.JSX.Element; BookingChip: ({ b, dense }: { b: import("@/agenda/services/agendaAttendance.service").AgendaBooking; dense?: boolean; }) => React.JSX.Element }) {
  return (
<div className="hidden md:grid grid-cols-7 divide-x divide-slate-200">
                      {week.days.map((d) => {
                        const list = bookingByDay.get(d.key) || [];
                        const blocksList = blockByDay.get(d.key) || [];
                        const isToday = d.key === todayKey;
                        return (
                          <div
                            key={d.key}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              const bookingId = e.dataTransfer.getData('text/plain');
                              handleDropToDate(d.key, bookingId);
                            }}
                            className={`min-h-[420px] min-w-0 flex flex-col ${isToday ? 'bg-brand-50/40' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => goToDay(d.date)}
                              className="flex items-baseline justify-center gap-1.5 h-10 border-b border-slate-200 text-sm hover:bg-slate-50"
                              aria-label={`Abrir ${dayLabel(d.date)}`}
                            >
                              <span className="text-slate-500">{WEEKDAYS[d.date.getDay()]}</span>
                              <span className={`tabular font-semibold ${isToday ? 'text-brand-700' : 'text-slate-900'}`}>{d.date.getDate()}</span>
                            </button>
                            <div className="p-1.5 space-y-1.5 flex-1">
                              {blocksList.map((b) => <BlockChip key={b.id} b={b} />)}
                              {list.map((b) => <BookingChip key={b.id} b={b} />)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
  );
}
