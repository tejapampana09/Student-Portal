import type { TabName } from '@/shared/config/tabs';
import { Archive, BookOpen, Calculator, CalendarCheck, CalendarDays, CalendarRange, ChartColumn, ClipboardList, Clock, GraduationCap, History, Home, Info, MessageSquareText, QrCode, Settings, User, type LucideIcon } from '@/shared/ui/icons';

export const TAB_ICONS: Record<TabName, LucideIcon> = {
  'home': Home,
  'attendance': CalendarCheck,
  'timetable': CalendarDays,
  'submit-code': QrCode,
  'hourly': Clock,
  'marks': ClipboardList,
  'past-internals': Archive,
  'semester-results': GraduationCap,
  'cgpa': Calculator,
  'subjects': BookOpen,
  'history': History,
  'feedback': MessageSquareText,
  'calendar': CalendarRange,
  'profile': User,
  'settings': Settings,
  'about': Info,
  'insights': ChartColumn
};