export const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

export const TURKISH_WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function formatTurkishDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${TURKISH_MONTHS[m - 1] || ''} ${y}`;
}

export function getMonthGridDays(year: number, monthIndex: number): Array<number | null> {
  const firstDay = new Date(year, monthIndex, 1);
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const totalDays = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<number | null> = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  eventDate: string; // YYYY-MM-DD
  details: string;
  location?: string;
}): string {
  const cleanDate = params.eventDate.replace(/-/g, '');
  if (!/^\d{8}$/.test(cleanDate)) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE';
  }
  const start = `${cleanDate}T190000`;
  const end = `${cleanDate}T235900`;
  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates: `${start}/${end}`,
    details: params.details,
    location: params.location || 'Otel / Etkinlik Mekanı',
  });
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
}

export function downloadIcsEvent(params: {
  title: string;
  eventDate: string;
  details: string;
  location?: string;
  organizerEmail?: string;
}): void {
  const cleanDate = params.eventDate.replace(/-/g, '');
  if (!/^\d{8}$/.test(cleanDate)) return;

  const escapeIcs = (str: string) =>
    str.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Modern Kent Orkestrasi//Etkinlik Takvimi//TR',
    'BEGIN:VEVENT',
    `UID:mko-${cleanDate}-${Date.now()}@modernkentorkestrasi`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${cleanDate}T190000`,
    `DTEND:${cleanDate}T235900`,
    `SUMMARY:${escapeIcs(params.title)}`,
    `DESCRIPTION:${escapeIcs(params.details)}`,
    `LOCATION:${escapeIcs(params.location || 'Etkinlik Salonu')}`,
    params.organizerEmail ? `ORGANIZER:mailto:${params.organizerEmail}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `modern-kent-orkestrasi-${cleanDate}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

import type { CalendarEvent, MusicGroup } from '../types/catalog';

export type GroupAvailabilityStatus = 'available' | 'option' | 'booked';

export interface GroupAvailabilityEntry {
  group: MusicGroup;
  status: GroupAvailabilityStatus;
  matchingEvent?: CalendarEvent;
}

export interface DateAvailabilitySummary {
  dayEvents: CalendarEvent[];
  groupStatuses: GroupAvailabilityEntry[];
  availableGroups: MusicGroup[];
  purelyAvailableGroups: MusicGroup[];
  optionGroups: MusicGroup[];
  bookedGroups: MusicGroup[];
  allBooked: boolean;
}

export function normalizeGroupKey(name: string): string {
  return name.trim().toLocaleLowerCase('tr-TR');
}

export function doesEventMatchGroup(evGroupName: string, targetGroupName: string): boolean {
  const evKey = normalizeGroupKey(evGroupName);
  const targetKey = normalizeGroupKey(targetGroupName);
  if (!evKey || !targetKey) return false;
  if (evKey === targetKey) return true;
  return evKey === 'tüm orkestra' || evKey === 'tüm kadro';
}

export function getDateGroupAvailability(
  isoDate: string,
  groups: MusicGroup[],
  events: CalendarEvent[]
): DateAvailabilitySummary {
  const dayEvents = isoDate ? events.filter((ev) => ev.eventDate === isoDate) : [];
  const groupStatuses: GroupAvailabilityEntry[] = groups.map((group) => {
    const matching = dayEvents.filter((ev) => doesEventMatchGroup(ev.groupName, group.name));
    const bookedMatch = matching.find((ev) => ev.status === 'booked');
    if (bookedMatch) {
      return { group, status: 'booked', matchingEvent: bookedMatch };
    }
    const optionMatch = matching.find((ev) => ev.status === 'option');
    if (optionMatch) {
      return { group, status: 'option', matchingEvent: optionMatch };
    }
    return {
      group,
      status: 'available',
      matchingEvent: matching[0],
    };
  });

  const purelyAvailableGroups = groupStatuses
    .filter((entry) => entry.status === 'available')
    .map((entry) => entry.group);
  const optionGroups = groupStatuses
    .filter((entry) => entry.status === 'option')
    .map((entry) => entry.group);
  const bookedGroups = groupStatuses
    .filter((entry) => entry.status === 'booked')
    .map((entry) => entry.group);
  const availableGroups = [...purelyAvailableGroups, ...optionGroups];

  return {
    dayEvents,
    groupStatuses,
    availableGroups,
    purelyAvailableGroups,
    optionGroups,
    bookedGroups,
    allBooked: groups.length > 0 && availableGroups.length === 0,
  };
}

export function isGroupBookedOnDate(
  isoDate: string,
  groupName: string,
  events: CalendarEvent[]
): boolean {
  if (!isoDate || !groupName.trim()) return false;
  return events.some(
    (ev) =>
      ev.eventDate === isoDate &&
      ev.status === 'booked' &&
      doesEventMatchGroup(ev.groupName, groupName)
  );
}

export function findDuplicateCalendarEvent(
  isoDate: string,
  groupName: string,
  events: CalendarEvent[],
  excludeEventId?: string | null
): CalendarEvent | undefined {
  const cleanDate = isoDate.trim();
  const targetKey = normalizeGroupKey(groupName);
  if (!cleanDate || !targetKey) return undefined;
  return events.find(
    (ev) =>
      ev.eventDate === cleanDate &&
      ev.id !== excludeEventId &&
      normalizeGroupKey(ev.groupName) === targetKey
  );
}

export function suggestNearbyAvailableDates(
  fromIsoDate: string,
  groups: MusicGroup[],
  events: CalendarEvent[],
  preferredGroupName?: string,
  limitCount = 3
): Array<{ isoDate: string; availableGroupNames: string[] }> {
  if (groups.length === 0) return [];
  const baseDate =
    fromIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(fromIsoDate)
      ? new Date(`${fromIsoDate}T12:00:00`)
      : new Date();
  if (Number.isNaN(baseDate.getTime())) return [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const suggestions: Array<{ isoDate: string; availableGroupNames: string[] }> = [];
  for (let offset = 1; offset <= 60 && suggestions.length < limitCount; offset++) {
    const candidate = new Date(baseDate);
    candidate.setDate(candidate.getDate() + offset);
    if (candidate < today) continue;
    const iso = toIsoDate(candidate.getFullYear(), candidate.getMonth(), candidate.getDate());
    const summary = getDateGroupAvailability(iso, groups, events);
    if (preferredGroupName && preferredGroupName.trim()) {
      const preferredEntry = summary.groupStatuses.find(
        (gs) => normalizeGroupKey(gs.group.name) === normalizeGroupKey(preferredGroupName)
      );
      if (preferredEntry && preferredEntry.status !== 'booked') {
        suggestions.push({
          isoDate: iso,
          availableGroupNames: summary.availableGroups.map((g) => g.name),
        });
      }
    } else if (summary.availableGroups.length > 0) {
      suggestions.push({
        isoDate: iso,
        availableGroupNames: summary.availableGroups.map((g) => g.name),
      });
    }
  }
  return suggestions;
}

