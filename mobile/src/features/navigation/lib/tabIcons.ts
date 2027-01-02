import type { TabName } from '@/shared/config/tabs';
import { Archive, BookOpen, Calculator, CalendarCheck, CalendarDays, CalendarRange, ChartColumn, ClipboardList, Clock, Fingerprint, Folder, FolderOpen, GraduationCap, History, Home, Info, Mail, MessageSquareText, Settings, User, Utensils, type LucideIcon } from '@/shared/ui/icons';

export const TAB_ICONS: Record<TabName, LucideIcon> = {
  'home': Home,
  'attendance': CalendarCheck,
  'timetable': CalendarDays,
  'submit-code': Fingerprint,
  'hourly': Clock,
  'marks': ClipboardList,
  'past-internals': Archive,
  'semester-results': GraduationCap,
  'cgpa': Calculator,
  'subjects': BookOpen,
  'history': History,
  'feedback': MessageSquareText,
  'mess': Utensils,
  'calendar': CalendarRange,
  'classroom': Folder,
  'pyqs': FolderOpen,
  'gmail': Mail,
  'profile': User,
  'settings': Settings,
  'about': Info,
  'insights': ChartColumn
};