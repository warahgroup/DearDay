import type { CalEvent } from '@/db/types';

export const event = (e: Partial<CalEvent>): CalEvent => ({ id: 'e', title: 'Event', description: '', notes: '', location: '', category: 'personal', color: null, allDay: true, startDate: '2026-01-01', endDate: e.startDate ?? '2026-01-01', startAt: null, endAt: null, repeat: null, exdates: [], seriesId: null, reminders: [], stickerId: null, createdAt: '2020-01-01T00:00:00.000Z', updatedAt: '2020-01-01T00:00:00.000Z', deletedAt: null, version: 0, ...e });
