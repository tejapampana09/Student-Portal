import { LegalPage } from '../components/LegalPage';

const SECTIONS = [
  { title: 'Acceptance', text: 'By using Student Portal you agree to these terms. If you do not agree, please stop using the app.' },
  { title: 'Independent student project', text: 'Student Portal is an unofficial utility made independently by students. It is not owned, operated or endorsed by SRM University AP.' },
  { title: 'Your responsibility', text: 'You are responsible for keeping your login details private and for following the rules of the university when you use the app, including for attendance codes and feedback. Use only your own account.' },
  { title: 'No warranty', text: 'The app is provided as it is, without warranty of any kind. Figures and projections can be wrong or out of date, and the student portal is always the official record. The developers are not responsible for portal downtime, changes or differences in data.' }
];

export function TermsScreen() {
  return <LegalPage title="Terms of Service" updated="30 December 2026" sections={SECTIONS} />;
}