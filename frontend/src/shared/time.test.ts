import { describe,it,expect } from 'vitest';
import { zonedToUtc,zonedLocal } from './time';
describe('Часовой пояс организации',()=>{
 it('переводит московское локальное время в UTC',()=>expect(zonedToUtc('2026-12-17T16:00','Europe/Moscow')).toBe('2026-12-17T13:00:00.000Z'));
 it('сохраняет границу дня в другом поясе',()=>expect(zonedLocal('2026-12-16T20:00:00Z','Asia/Novosibirsk')).toBe('2026-12-17T03:00'));
 it('учитывает летнее и зимнее время',()=>{expect(zonedToUtc('2026-07-17T16:00','Europe/Berlin')).toBe('2026-07-17T14:00:00.000Z');expect(zonedToUtc('2026-12-17T16:00','Europe/Berlin')).toBe('2026-12-17T15:00:00.000Z')});
});
