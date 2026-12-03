import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { CalendarEvent, MusicGroup } from '../types/catalog';
import {
  formatTurkishDate,
  getDateGroupAvailability,
  getMonthGridDays,
  toIsoDate,
  TURKISH_MONTHS,
  TURKISH_WEEKDAYS_SHORT,
} from '../utils/calendarUtils';

interface AvailabilityCalendarProps {
  events: CalendarEvent[];
  groups?: MusicGroup[];
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  compact?: boolean;
}

export function AvailabilityCalendar({
  events,
  groups = [],
  selectedDate,
  onSelectDate,
  compact = false,
}: AvailabilityCalendarProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const eventMap = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const existing = map.get(ev.eventDate);
      if (existing) {
        existing.push(ev);
      } else {
        map.set(ev.eventDate, [ev]);
      }
    }
    return map;
  }, [events]);

  const cells = useMemo(() => getMonthGridDays(viewYear, viewMonth), [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedEvents = selectedDate ? eventMap.get(selectedDate) ?? [] : [];
  const selectedSummary = useMemo(
    () =>
      selectedDate && groups.length > 0
        ? getDateGroupAvailability(selectedDate, groups, selectedEvents)
        : null,
    [selectedDate, groups, selectedEvents]
  );

  return (
    <div className="border border-[#D4AF6A]/45 bg-[#081726] p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarIcon className="w-4 h-4 text-[#D4AF6A] shrink-0" />
          <h3 className="font-display text-base sm:text-lg text-[#D4AF6A] truncate">
            {TURKISH_MONTHS[viewMonth]} {viewYear}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Önceki Ay"
            className="p-1.5 border border-[#D4AF6A]/40 text-[#F5EFE6] hover:border-[#D4AF6A] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={nextMonth}
            aria-label="Sonraki Ay"
            className="p-1.5 border border-[#D4AF6A]/40 text-[#F5EFE6] hover:border-[#D4AF6A] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Gün başlıkları */}
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] uppercase tracking-wider text-[#D4AF6A]/80">
        {TURKISH_WEEKDAYS_SHORT.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Takvim gün hücreleri */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, idx) => {
          if (day === null) {
            return <div key={`empty-${idx}`} className="h-9 sm:h-10" />;
          }
          const iso = toIsoDate(viewYear, viewMonth, day);
          const dayEvents = eventMap.get(iso) ?? [];
          const isSelected = selectedDate === iso;

          const bookedEvents = dayEvents.filter((ev) => ev.status === 'booked');
          const optionEvents = dayEvents.filter((ev) => ev.status === 'option');

          let statusStyle = 'border-[#D4AF6A]/20 bg-[#06111B] text-[#F5EFE6] hover:border-[#D4AF6A]';
          let statusMark = '';
          let daySummaryText = 'Müsait';

          if (groups.length > 0) {
            const summary = getDateGroupAvailability(iso, groups, dayEvents);
            if (summary.allBooked) {
              statusStyle =
                'border-red-500/45 bg-red-950/45 text-red-200 hover:border-red-400';
              statusMark = 'Dolu';
              daySummaryText = 'Tüm gruplar dolu';
            } else if (summary.bookedGroups.length > 0) {
              statusStyle =
                'border-orange-400/55 bg-orange-950/40 text-orange-200 hover:border-orange-300';
              statusMark = `${summary.bookedGroups.length} Dolu`;
              daySummaryText = `${summary.bookedGroups.length} grup dolu · ${summary.availableGroups.length} grup müsait`;
            } else if (summary.optionGroups.length > 0 || optionEvents.length > 0) {
              statusStyle =
                'border-amber-400/50 bg-amber-950/40 text-amber-200 hover:border-amber-300';
              statusMark = 'Ops';
              daySummaryText = 'Opsiyonlu tarih';
            } else if (bookedEvents.length > 0) {
              statusStyle =
                'border-orange-400/55 bg-orange-950/40 text-orange-200 hover:border-orange-300';
              statusMark = 'Kısmi';
              daySummaryText = bookedEvents.map((e) => `${e.title} (${e.groupName})`).join(', ');
            }
          } else if (bookedEvents.length > 0) {
            statusStyle =
              'border-red-500/45 bg-red-950/45 text-red-200 hover:border-red-400';
            statusMark = 'Dolu';
            daySummaryText = bookedEvents.map((e) => `${e.title} (${e.groupName})`).join(', ');
          } else if (optionEvents.length > 0) {
            statusStyle =
              'border-amber-400/50 bg-amber-950/40 text-amber-200 hover:border-amber-300';
            statusMark = 'Ops';
            daySummaryText = optionEvents.map((e) => `${e.title} (${e.groupName})`).join(', ');
          }

          if (isSelected) {
            statusStyle =
              'border-[#D4AF6A] bg-[#D4AF6A] text-[#06111B] font-semibold';
          }

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              title={`${formatTurkishDate(iso)} — ${daySummaryText}`}
              className={`${
                compact ? 'h-9' : 'h-10 sm:h-11'
              } border text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${statusStyle}`}
            >
              <span>{day}</span>
              {statusMark && !isSelected && (
                <span className="text-[9px] font-sans leading-none opacity-90 truncate max-w-full px-0.5">
                  {statusMark}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Açıklama Şeridi (Renk + Metin) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#D4AF6A]/20 text-[11px] text-[#F5EFE6]/75">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>
            <span className="inline-block w-2.5 h-2.5 border border-[#D4AF6A]/40 bg-[#06111B] mr-1 align-middle" />
            Müsait
          </span>
          <span>
            <span className="inline-block w-2.5 h-2.5 border border-amber-400/60 bg-amber-950/60 mr-1 align-middle" />
            Opsiyonlu
          </span>
          {groups.length > 1 && (
            <span>
              <span className="inline-block w-2.5 h-2.5 border border-orange-400/60 bg-orange-950/60 mr-1 align-middle" />
              Kısmi Dolu
            </span>
          )}
          <span>
            <span className="inline-block w-2.5 h-2.5 border border-red-500/60 bg-red-950/60 mr-1 align-middle" />
            {groups.length > 1 ? 'Tam Dolu' : 'Rezerve (Dolu)'}
          </span>
        </div>
        {selectedDate && (
          <span className="text-[#D4AF6A] font-medium">
            Seçili: {formatTurkishDate(selectedDate)}
          </span>
        )}
      </div>

      {(selectedEvents.length > 0 || selectedSummary) && (
        <div className="border border-[#D4AF6A]/35 bg-[#06111B] px-3 py-2 text-xs space-y-1.5">
          {selectedEvents.map((ev) => (
            <div key={ev.id} className="space-y-0.5 border-b border-[#D4AF6A]/15 last:border-b-0 pb-1 last:pb-0">
              <p
                className={`font-medium ${
                  ev.status === 'booked'
                    ? 'text-red-300'
                    : ev.status === 'option'
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                {ev.status === 'booked'
                  ? 'Rezerve (Dolu)'
                  : ev.status === 'option'
                  ? 'Opsiyonlu'
                  : 'Müsait'}
                {ev.timeSlot ? ` · ${ev.timeSlot}` : ''}
              </p>
              <p className="text-[#F5EFE6]/85">
                {ev.title} ({ev.groupName})
              </p>
            </div>
          ))}

          {selectedSummary && (
            <p className="text-[11px] pt-0.5 text-[#F5EFE6]/80">
              {selectedSummary.allBooked ? (
                <span className="text-red-300 font-medium">
                  Bu tarihte tüm gruplarımız rezerve edilmiştir (dolu).
                </span>
              ) : (
                <>
                  <span className="text-emerald-300 font-medium">Müsait Gruplar: </span>
                  <span>
                    {selectedSummary.availableGroups.map((g) => g.name).join(', ')}
                  </span>
                </>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

