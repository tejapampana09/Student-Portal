import { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { getIsoDateString, monthLabel } from '../lib/dates';
import { createStyles } from '../lib/scale';
import { BottomSheet } from './BottomSheet';
import { Text } from './Text';
import { ChevronLeft, ChevronRight } from './icons';
import { UI } from './theme';

interface DateSheetProps {
  title: string;
  value: string;
  min?: string;
  max?: string;
  onClose: () => void;
  onSelect: (date: string) => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DateSheet({ title, value, min = '', max = '9999', onClose, onSelect }: DateSheetProps) {
  const [month, setMonth] = useState(() => value.slice(0, 7));
  const [year, index] = month.split('-').map(Number);
  const offset = new Date(year, index - 1, 1).getDay();
  const count = new Date(year, index, 0).getDate();
  const days = [...Array<null>(offset).fill(null), ...Array.from({ length: count }, (_, day) => getIsoDateString(new Date(year, index - 1, day + 1)))];
  const move = (step: number) => setMonth(getIsoDateString(new Date(year, index - 1 + step, 1)).slice(0, 7));

  return (
    <BottomSheet visible onClose={onClose}>
      <View style={styles.sheet}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.head}>
          <TouchableOpacity onPress={() => move(-1)} disabled={month <= min.slice(0, 7)} hitSlop={10} accessibilityLabel="Previous month"><ChevronLeft size={22} color={month <= min.slice(0, 7) ? UI.borderStrong : UI.ink} /></TouchableOpacity>
          <Text style={styles.month}>{monthLabel(month)}</Text>
          <TouchableOpacity onPress={() => move(1)} disabled={month >= max.slice(0, 7)} hitSlop={10} accessibilityLabel="Next month"><ChevronRight size={22} color={month >= max.slice(0, 7) ? UI.borderStrong : UI.ink} /></TouchableOpacity>
        </View>
        <View style={styles.grid}>
          {WEEKDAYS.map(day => <Text key={day} style={styles.weekday}>{day}</Text>)}
          {days.map((date, position) => {
            if (!date) return <View key={position} style={styles.cell} />;
            const blocked = date < min || date > max;
            return <TouchableOpacity key={date} style={[styles.cell, date === value && styles.chosen]} disabled={blocked} onPress={() => onSelect(date)} accessibilityLabel={date} accessibilityState={{ selected: date === value, disabled: blocked }}><Text style={[styles.day, blocked && styles.blocked, date === value && styles.chosenText]}>{Number(date.slice(8))}</Text></TouchableOpacity>;
          })}
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = createStyles({
  sheet: { padding: 20, gap: 12 },
  title: { fontSize: 16, fontWeight: '800', color: UI.ink },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  month: { fontSize: 14, fontWeight: '800', color: UI.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.28%', textAlign: 'center', fontSize: 11, fontWeight: '700', color: UI.subtle, paddingVertical: 6 },
  cell: { width: '14.28%', height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  chosen: { backgroundColor: UI.blue },
  day: { fontSize: 14, fontWeight: '600', color: UI.ink },
  blocked: { color: UI.borderStrong },
  chosenText: { color: '#FFFFFF', fontWeight: '800' }
});