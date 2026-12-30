export type SimulationDayStatus = 'absent' | 'present';

export interface AttendanceShape {
  subject_code: string;
  subject_name: string;
  attended: number;
  conducted: number;
  od_ml_percentage: number;
  percentage: number;
  absent: number;
}

export interface DayClassSlot {
  slotIndex: number;
  code: string;
}

export interface SubjectSimulationResult {
  subject_code: string;
  subject_name: string;
  originalAttended: number;
  originalConducted: number;
  originalPercentage: number;
  simulatedAttended: number;
  simulatedConducted: number;
  simulatedPercentage: number;
  missedClasses: number;
  attendedClasses: number;
  percentageDiff: number;
  classesNeeded: number;
  remainingBunks: number;
  status: 'safe' | 'warning' | 'danger';
}

export interface SimulationSummary {
  totalMissedClasses: number;
  totalAttendedClasses: number;
  subjects: SubjectSimulationResult[];
}