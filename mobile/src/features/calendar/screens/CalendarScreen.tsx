import { useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { formatRange } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Text } from '@/shared/ui/Text';
import { useChromePadding } from '@/shared/ui/theme';
import { currentTerm, eventStatus, NOTES, TERMS, type CalendarEvent, type EventStatus, type Term } from '../lib/calendar';

const OPTIONS: { value: Term; label: string }[] = [{ value: 'odd', label: 'Odd semester' }, { value: 'even', label: 'Even semester' }, { value: 'summer', label: 'Summer term' }];
const LOOKS: Record<EventStatus, { label: string; border: string; color: string }> = {
  completed: { label: 'Completed', border: '#DCE4F2', color: '#78869C' },
  ongoing: { label: 'Ongoing', border: '#007953', color: '#007953' },
  upcoming: { label: 'Upcoming', border: '#93C5FD', color: '#2563EB' }
};

function EventCard({ event }: { event: CalendarEvent }) {
  const status = eventStatus(event);
  const look = LOOKS[status];
  return (
    <View style={[styles.card, { borderColor: look.border }]}>
      <Text style={[styles.title, status === 'completed' && styles.faded]}>{event.title}</Text>
      <Text style={styles.date}>{formatRange(event)} | {event.day}</Text>
      <Text style={[styles.status, { color: look.color }]}>{look.label}</Text>
    </View>
  );
}

function EventList({ title, events, showPast }: { title: string; events: CalendarEvent[]; showPast: boolean }) {
  const shown = showPast ? events : events.filter(event => eventStatus(event) !== 'completed');
  if (!events.length) return null;
  return (
    <>
      <Text style={styles.section}>{title}</Text>
      {shown.length ? shown.map(event => <EventCard key={`${event.title}-${event.start.getTime()}`} event={event} />) : <Text style={styles.empty}>All of these are over.</Text>}
    </>
  );
}

export function CalendarScreen() {
  const chrome = useChromePadding();
  const [term, setTerm] = useState<Term>(currentTerm);
  const [showPast, setShowPast] = useState(false);
  const { events, holidays } = TERMS[term];

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]}>
      <ScreenHeader title="Academic Calendar" subtitle="AY 2026-27, saved in the app" />
      <Chips options={OPTIONS} selected={term} onSelect={setTerm} />
      {events.length || holidays.length ? <TouchableOpacity onPress={() => setShowPast(!showPast)} hitSlop={8} accessibilityRole="button"><Text style={styles.toggle}>{showPast ? 'Hide completed dates' : 'Show completed dates'}</Text></TouchableOpacity> : <Text style={styles.empty}>The academic calendar lists no dates for this term.</Text>}
      <EventList title="Schedule" events={events} showPast={showPast} />
      <EventList title="Holidays" events={holidays} showPast={showPast} />
      <Text style={styles.section}>Notes</Text>
      {NOTES.map(note => <Text key={note} style={styles.note}>{note}</Text>)}
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 10, paddingVertical: 14, gap: 10 },
  toggle: { fontSize: 12, fontWeight: '700', color: '#2563EB' },
  section: { fontSize: 13, fontWeight: '800', color: '#61718C', marginTop: 8 },
  card: { backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, padding: 14 },
  title: { fontSize: 13, fontWeight: '700', color: '#12213F', lineHeight: 18 },
  faded: { color: '#78869C' },
  date: { fontSize: 12, color: '#61718C', marginTop: 4 },
  status: { fontSize: 11, fontWeight: '800', marginTop: 4 },
  empty: { fontSize: 13, color: '#61718C' },
  note: { fontSize: 12, color: '#61718C', lineHeight: 18 }
});