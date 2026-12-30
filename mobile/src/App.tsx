import { useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Home as House,
  MapPin,
  RefreshCw,
  ChartNoAxesColumn,
  Minus,
  Plus,
  NotebookTabs,
  LogOut,
  X,
  Calculator,
  Bell,
  LockKeyhole,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import logo from '../../public/icons/512x512.png';
import { ALL_DAYS } from '../../src/shared/utils/timetable';
import { useSession, type Session, type Tab } from './Session';
import { Campus } from './Art';
import {
  campusNow,
  clock,
  dateLabel,
  dayAt,
  forecast,
  ratio,
  scheduleFor,
  type Student,
} from './academics';
import type { AttendanceSubject } from './portal/types';
import { resultTotals, subjectTotals, gpaFromTotals, parseSemesterNumber, GRADE_POINTS } from './gpa';
import './style.css';

type View = Session & { data: Student };
const tabs = { Home: House, Attendance: ChartNoAxesColumn, Timetable: CalendarDays, Marks: GraduationCap };
const badge = (n: number) => (n < 75 ? 'bad' : n < 80 ? 'warn' : 'good');
const percentage = (n: number) => Number(n.toFixed(1)) + '%';
const stamp = (t?: number) =>
  t
    ? new Date(t).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      }) + ' IST'
    : 'Not synced';
const name = (s: Student) => s.profile.studentName || 'Student';
const initials = (s: Student) =>
  name(s)
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join('')
    .toUpperCase();

function Message({ s }: { s: Session }) {
  return s.message ? (
    <div className="message" role="status">
      <AlertCircle size={18} />
      <span>{s.message}</span>
      {s.auth && s.data ? (
        <button onClick={() => s.open()} disabled={s.busy}>
          Sign in
        </button>
      ) : (
        <button aria-label="Dismiss" onClick={() => s.say('')}>
          <X size={16} />
        </button>
      )}
    </div>
  ) : null;
}
function Welcome({ s }: { s: Session }) {
  return (
    <main className="welcome">
      <div className="cover">
        <Campus />
        <div className="brand">
          <img src={logo} alt="" />
          Student Portal
        </div>
      </div>
      <div className="intro">
        <div className="eyebrow">SRM UNIVERSITY AP</div>
        <h1>
          Your campus,
          <br />
          <em>in your pocket.</em>
        </h1>
        <p>Stay on top of attendance, classes and marks, even when you’re offline.</p>
        <Message s={s} />
        <button className="primary" disabled={!s.ready || s.busy} onClick={() => s.open()}>
          {!s.ready ? 'Opening…' : s.busy ? 'Connecting to SRM…' : 'Sign in with SRM'}
          <ArrowRight size={21} />
        </button>
        <button className="secondary" disabled={!s.ready || s.busy} onClick={s.preview}>
          Explore with sample data
        </button>
        <aside>
          <LockKeyhole size={16} />
          <span>Sign in on the official SRM page. Your password stays between you and SRM.</span>
        </aside>
        <small>Unofficial student app</small>
      </div>
    </main>
  );
}
function Segments({
  items,
  value,
  change,
}: {
  items: string[];
  value: string;
  change: (s: string) => void;
}) {
  return (
    <div className="segments">
      {items.map((item) => (
        <button key={item} aria-pressed={value === item} onClick={() => change(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}
function Blank({ children }: { children: ReactNode }) {
  return (
    <div className="blank">
      <BookOpen size={22} />
      {children}
    </div>
  );
}
function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="section">
      <h2>{children}</h2>
      {extra}
    </div>
  );
}
function Overall({ data }: { data: Student }) {
  const total = data.attendance.reduce((sum, r) => sum + (+r.classes_conducted || 0), 0);
  const attended = data.attendance.reduce((sum, r) => sum + forecast(r).counted, 0);
  const pct = total ? (attended * 100) / total : 0;
  const short = data.attendance.filter((r) => +r.classes_conducted && ratio(r) < 75).length;
  return (
    <div className="overall">
      <div className="ring" style={{ background: 'conic-gradient(#70f2d6 ' + pct + '%, #ffffff33 0)' }}>
        <div>{total ? percentage(pct) : '—'}</div>
      </div>
      <div>
        <strong>Overall attendance</strong>
        <span>
          {!total ? 'No classes recorded' : short ? short + ' below 75%' : 'All subjects on track'}
        </span>
      </div>
    </div>
  );
}
function Slots({
  data,
  day,
  minutes = -1,
  limit = 99,
}: {
  data: Student;
  day: string;
  minutes?: number;
  limit?: number;
}) {
  const slots = scheduleFor(data.schedule, day);
  if (!slots.length)
    return (
      <Blank>
        {data.updated.schedule ? 'No classes scheduled for ' + day + '.' : 'Timetable has not synced yet.'}
      </Blank>
    );
  const first = slots.findIndex((s) => s.end > minutes);
  const begin = limit === 99 ? 0 : first < 0 ? 0 : first;
  if (first === -1 && limit !== 99) return <Blank>Done for today. Enjoy your evening!</Blank>;
  return (
    <div className="card slots">
      {slots.slice(begin, begin + limit).map((s, i) => {
        const ongoing = s.start >= 0 && minutes >= s.start && minutes < s.end;
        const next = i + begin === first && minutes >= 0;
        return (
          <div key={s.slot} className={'slot ' + (next ? 'active' : '')}>
            <div className="hour">
              {s.start < 0 ? 'Slot ' + s.slot : clock(s.start).split(' ')[0]}
              <small>{s.start < 0 ? '' : clock(s.start).split(' ')[1]}</small>
            </div>
            <div className="track">
              <i />
            </div>
            <div className="flex">
              <div className="meta">
                {s.code}
                {next ? <b>{ongoing ? 'NOW' : 'NEXT'}</b> : null}
              </div>
              <strong>{s.title}</strong>
              <div className="line">
                {s.room && (
                  <>
                    <MapPin size={13} />
                    {s.room}
                    <span>·</span>
                  </>
                )}
                {s.end >= 0 ? 'Ends ' + clock(s.end) : 'Time pending'}
              </div>
              {s.teacher && limit === 99 ? <small>{s.teacher}</small> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Dashboard({ s }: { s: View }) {
  const { data, setTab } = s;
  const now = campusNow(s.now);
  const greeting =
    now.minutes < 720 ? 'Good morning' : now.minutes < 1020 ? 'Good afternoon' : 'Good evening';
  return (
    <>
      <div className="eyebrow">
        {dateLabel(now.date, { weekday: 'long', day: 'numeric', month: 'long' })}
      </div>
      <h1>
        {greeting},<br />
        {name(data).split(' ')[0]}
        <em>.</em>
      </h1>
      <button className="hero" onClick={() => setTab('Attendance')}>
        <Campus />
        <Overall data={data} />
        <span className="jump">
          <ArrowUpRight size={18} />
        </span>
      </button>
      <div className="stats">
        <button className="card stat" onClick={() => setTab('Marks')}>
          <GraduationCap />
          <div>
            <small>CGPA</small>
            <strong>{data.results.cgpa || '—'}</strong>
          </div>
          <ChevronRight />
        </button>
        <button className="card stat purple" onClick={() => setTab('Timetable')}>
          <CalendarDays />
          <div>
            <small>Classes today</small>
            <strong>{data.updated.schedule ? scheduleFor(data.schedule, now.day).length : '—'}</strong>
          </div>
          <ChevronRight />
        </button>
      </div>
      <SectionTitle
        extra={
          <button className="link" onClick={() => setTab('Timetable')}>
            Full week <ChevronRight size={15} />
          </button>
        }
      >
        Today’s classes
      </SectionTitle>
      <Slots data={data} day={now.day} minutes={now.minutes} limit={3} />
      <SectionTitle>Attendance watch</SectionTitle>
      {data.attendance.length ? (
        <div className="card list">
          {[...data.attendance]
            .sort((a, b) => ratio(a) - ratio(b))
            .slice(0, 3)
            .map((r) => (
              <button key={r.subject_code} onClick={() => setTab('Attendance')} className="row">
                <span className="flex">{r.subject_name}</span>
                <b className={badge(ratio(r))}>{percentage(ratio(r))}</b>
                <ChevronRight size={16} />
              </button>
            ))}
        </div>
      ) : (
        <Blank>No attendance records yet.</Blank>
      )}
    </>
  );
}
function Schedule({ s }: { s: View }) {
  const now = campusNow(s.now);
  const [selected, pick] = useState('');
  const day = selected || now.day;
  const monday = dayAt(now.date, -((ALL_DAYS.indexOf(now.day) + 6) % 7));
  return (
    <>
      <h1>Timetable</h1>
      <div className="sub">This week · India time</div>
      <div className="week">
        {[...ALL_DAYS.slice(1), 'Sunday'].map((d, i) => (
          <button aria-pressed={day === d} key={d} onClick={() => pick(d)}>
            <small>{d.slice(0, 2)}</small>
            {Number(dayAt(monday, i).slice(-2))}
          </button>
        ))}
      </div>
      <SectionTitle extra={<small>{scheduleFor(s.data.schedule, day).length} classes</small>}>
        {day}
      </SectionTitle>
      <Slots data={s.data} day={day} minutes={day === now.day ? now.minutes : -1} />
      <SectionTitle>Registered subjects</SectionTitle>
      <div className="card list">
        {s.data.schedule.subjects.map((course) => (
          <details key={course.code}>
            <summary>
              {course.name}
              <b>{course.credit || '—'} cr</b>
            </summary>
            <p>{[course.code, course.faculty, course.classrooms].filter(Boolean).join(' · ')}</p>
          </details>
        ))}
      </div>
      {!s.data.schedule.subjects.length && <Blank>Subject details are unavailable.</Blank>}
      <div className="fine">Timetable updated {stamp(s.data.updated.schedule)}</div>
    </>
  );
}
function Counter({ label, value, change }: { label: string; value: number; change: (v: number) => void }) {
  return (
    <div className="counter">
      <span>{label}</span>
      <button aria-label={'Decrease ' + label} disabled={value === 0} onClick={() => change(value - 1)}>
        <Minus size={17} />
      </button>
      <b>{value}</b>
      <button aria-label={'Increase ' + label} disabled={value >= 100} onClick={() => change(value + 1)}>
        <Plus size={17} />
      </button>
    </div>
  );
}
function Course({ row }: { row: AttendanceSubject }) {
  const [attend, add] = useState(0),
    [skip, miss] = useState(0);
  const pct = ratio(row),
    f = forecast(row, attend, skip);
  const advice = !f.total
    ? 'No classes yet'
    : f.attendMore
      ? 'Attend the next ' + f.attendMore + ' to reach 75%'
      : f.canSkip
        ? 'Can miss ' + f.canSkip + ' and keep 75%'
        : 'No classes to spare';
  return (
    <details className="course card">
      <summary>
        <div className="between">
          <div>
            <small>{row.subject_code}</small>
            <strong>{row.subject_name}</strong>
          </div>
          <b className={badge(pct)}>{percentage(pct)}</b>
        </div>
        <div className="bar">
          <div className={badge(pct)} style={{ width: pct + '%' }} />
          <i />
        </div>
        <div className="between">
          <small>
            {row.present} of {row.classes_conducted} present
          </small>
          <span className="link">
            What if <ChevronRight size={15} />
          </span>
        </div>
      </summary>
      <div className="plan">
        <p>
          {row.absent} absent · {row.od_ml_taken || 0} OD / ML
        </p>
        <Counter label="Attend" value={attend} change={add} />
        <Counter label="Miss" value={skip} change={miss} />
        <div className="projection">
          <b>{percentage(f.percent)}</b> {advice}
        </div>
        <div className="between">
          <small>Estimated with existing leave credit.</small>
          <button
            className="link"
            onClick={() => {
              add(0);
              miss(0);
            }}
          >
            Reset
          </button>
        </div>
      </div>
    </details>
  );
}
function Attendance({ s }: { s: View }) {
  const { data } = s;
  const [mode, change] = useState('Subjects'),
    [filter, setFilter] = useState('All'),
    [date, setDate] = useState('');
  const days = data.hourly?.days?.filter((d) => filter === 'All' || d.periods.includes(filter)) ?? [];
  const today =
    data.updated.today && campusNow(new Date(data.updated.today)).date === campusNow(s.now).date
      ? data.today
      : [];
  const history = data.history.find((item) => item.date === date) ?? data.history[0];
  return (
    <>
      <h1>Attendance</h1>
      <div className="hero mini">
        <Overall data={data} />
      </div>
      <Segments items={['Subjects', 'Hourly', 'History']} value={mode} change={change} />
      {mode === 'Subjects' && (
        <>
          {today.length > 0 && (
            <>
              <SectionTitle>Marked today</SectionTitle>
              <div className="card list">
                {today.map((r, i) => (
                  <div key={i} className="row">
                    <small>#{r.hour}</small>
                    <span className="flex">{r.subject}</span>
                    <b className={r.status === 'P' ? 'good' : 'bad'}>
                      {r.status === 'P' ? 'Present' : 'Absent'}
                    </b>
                  </div>
                ))}
              </div>
            </>
          )}
          <SectionTitle extra={<small>Target 75%</small>}>By subject</SectionTitle>
          {data.attendance.length ? (
            data.attendance.map((r) => <Course key={r.subject_code} row={r} />)
          ) : (
            <Blank>No subjects reported yet.</Blank>
          )}
          <div className="fine">Attendance updated {stamp(data.updated.attendance)}</div>
        </>
      )}
      {mode === 'Hourly' && (
        <>
          <div className="chips">
            {['All', 'P', 'A', 'OD', 'ML'].map((x) => (
              <button key={x} aria-pressed={filter === x} onClick={() => setFilter(x)}>
                {x === 'P' ? 'Present' : x === 'A' ? 'Absent' : x}
              </button>
            ))}
          </div>
          <div className="card list">
            {days.map((d) => (
              <div className="periods" key={d.date}>
                <strong>
                  {dateLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                </strong>
                <div>
                  {d.periods.map((p, i) => (
                    <div key={i}>
                      <small>{data.hourly?.periods[i] || i + 1}</small>
                      <b className={p === 'P' ? 'good' : p === 'A' ? 'bad' : p ? 'warn' : ''}>{p || '–'}</b>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {!days.length && <Blank>{s.busy ? 'Loading periods…' : 'No matching periods.'}</Blank>}
          <div className="fine">Hourly report updated {stamp(data.updated.hourly)}</div>
        </>
      )}
      {mode === 'History' &&
        (history ? (
          <>
            <label>
              Daily record
              <select value={history.date} onChange={(e) => setDate(e.target.value)}>
                {data.history.map((h) => (
                  <option key={h.date} value={h.date}>
                    {dateLabel(h.date, { day: 'numeric', month: 'long', year: 'numeric' })}
                  </option>
                ))}
              </select>
            </label>
            <div className="card list">
              {history.rows.map((r) => (
                <div key={r.subject_code} className="row">
                  <span className="flex">
                    {r.subject_name}
                    <small>
                      {r.present} of {r.classes_conducted}
                    </small>
                  </span>
                  <b className={badge(ratio(r))}>{percentage(ratio(r))}</b>
                </div>
              ))}
            </div>
            <p className="fine">Up to 200 daily records are kept on this device.</p>
          </>
        ) : (
          <Blank>History starts with your first attendance sync.</Blank>
        ))}
    </>
  );
}
function CalculatorView({ data }: { data: Student }) {
  const [grades, setGrades] = useState<Record<string, string>>({});
  const term = parseSemesterNumber(data.profile.semester || '');
  const previous = resultTotals(data.results.rows, term);
  const projected = subjectTotals(
    data.schedule.subjects.map((c) => ({ credits: c.credit, grade: grades[c.code] || '' })),
  );
  const weight = previous.credits + projected.credits;
  const valid = term === 1 || (term > 1 && previous.credits > 0);
  const total =
    valid && projected.credits
      ? gpaFromTotals({ credits: weight, gradePoints: previous.gradePoints + projected.gradePoints })
      : null;
  return (
    <>
      <div className="card projection big">
        <div>
          <small>Expected SGPA</small>
          <strong>{gpaFromTotals(projected) || '—'}</strong>
        </div>
        <Calculator />
        <div>
          <small>Projected CGPA</small>
          <strong>{total || '—'}</strong>
        </div>
      </div>
      <p>
        Includes {projected.credits} graded credits and {previous.credits} earlier credits. Unselected
        grades are excluded.
      </p>
      {!valid && <div className="message">Semester history is needed to project CGPA.</div>}
      <SectionTitle
        extra={
          <button className="link" onClick={() => setGrades({})}>
            Reset grades
          </button>
        }
      >
        Expected grades
      </SectionTitle>
      <div className="card list">
        {data.schedule.subjects.map((c) => (
          <label key={c.code} className="row">
            <span className="flex">
              {c.name}
              <small>{c.credit || 0} credits</small>
            </span>
            <select
              aria-label={c.code + ' grade'}
              value={grades[c.code] || ''}
              onChange={(e) => setGrades({ ...grades, [c.code]: e.target.value })}
            >
              <option value="">—</option>
              {Object.keys(GRADE_POINTS).map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {!data.schedule.subjects.length && <Blank>Sync registered subjects to estimate your GPA.</Blank>}
    </>
  );
}
function Marks({ s }: { s: View }) {
  const { data } = s;
  const [mode, change] = useState('Internals');
  const [sem, pick] = useState('');
  const [past, choose] = useState('');
  const semesters = [...new Set(data.results.rows.map((row) => row.semester))].reverse();
  const selected = sem || semesters[0];
  const rows = data.results.rows.filter((row) => row.semester === selected);
  return (
    <>
      <h1>Marks</h1>
      <div className="sub">
        Semester {data.profile.semester || '—'} · CGPA {data.results.cgpa || '—'}
      </div>
      <Segments items={['Internals', 'Results', 'Calculator']} value={mode} change={change} />
      {mode === 'Internals' && (
        <>
          {data.past.length > 0 && (
            <label>
              Exam period
              <select
                value={past}
                onChange={(e) => {
                  const id = e.target.value;
                  choose(id);
                  if (id && !data.archive[id]) void s.loadPast(id);
                }}
                disabled={s.busy}
              >
                <option value="">Current semester</option>
                {data.past.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {past ? (
            <>
              {data.archive[past]?.length ? (
                <div className="card list">
                  {data.archive[past].map((r, i) => (
                    <div className="row" key={i}>
                      <span className="flex">
                        {r.description}
                        <small>{r.component_type}</small>
                      </span>
                      <b>
                        {r.mark_obtained} / {r.max_mark}
                      </b>
                    </div>
                  ))}
                </div>
              ) : (
                <Blank>{s.busy ? 'Loading marks…' : 'No marks available.'}</Blank>
              )}
              {!s.demo && (
                <button className="secondary" disabled={s.busy} onClick={() => s.loadPast(past)}>
                  Reload earlier marks
                </button>
              )}
            </>
          ) : (
            <>
              <div className="card list">
                {data.marks.map((r, i) => (
                  <details key={i}>
                    <summary>
                      <span>
                        {r.subject_name}
                        <small>{r.subject_code}</small>
                      </span>
                      <b>
                        {r.marks_obtained} / {r.max_marks}
                      </b>
                    </summary>
                    {r.exams.length ? (
                      r.exams.map((e, j) => (
                        <p className="between" key={j}>
                          {e.name}
                          <b>{e.converted || e.conducted}</b>
                        </p>
                      ))
                    ) : (
                      <p>No exam breakdown available.</p>
                    )}
                  </details>
                ))}
              </div>
              {!data.marks.length && (
                <Blank>{s.busy ? 'Loading marks…' : 'No internal marks available.'}</Blank>
              )}
              <div className="fine">Internals updated {stamp(data.updated.marks)}</div>
            </>
          )}
        </>
      )}
      {mode === 'Results' &&
        (rows.length ? (
          <>
            <div className="chips">
              {semesters.map((semester) => (
                <button key={semester} aria-pressed={selected === semester} onClick={() => pick(semester)}>
                  Sem {semester}
                </button>
              ))}
            </div>
            <SectionTitle>SGPA {gpaFromTotals(resultTotals(rows)) || '—'}</SectionTitle>
            <div className="card list">
              {rows.map((c, i) => (
                <div className="row" key={i}>
                  <span className="flex">
                    {c.title}
                    <small>
                      {c.code} · {c.credit} credits
                    </small>
                  </span>
                  <b className="grade">{c.grade}</b>
                </div>
              ))}
            </div>
            <div className="fine">Results updated {stamp(data.updated.results)}</div>
          </>
        ) : (
          <Blank>Semester results are not available.</Blank>
        ))}
      {mode === 'Calculator' && <CalculatorView data={data} />}
    </>
  );
}
function Profile({ s }: { s: View }) {
  const { data } = s;
  const [confirm, ask] = useState(false);
  const [credits, show] = useState(false);
  return (
    <>
      <h1>Profile</h1>
      <div className="card identity">
        <div className="avatar">{initials(data)}</div>
        <h2>{name(data)}</h2>
        <p>{data.profile.registerNo}</p>
        <small>
          {[
            data.profile.program,
            data.profile.section,
            data.profile.semester ? 'Sem ' + data.profile.semester : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </div>
      <SectionTitle>On this device</SectionTitle>
      <div className="card list">
        <button
          className="row"
          role="switch"
          aria-checked={data.reminders}
          onClick={s.alerts}
          disabled={s.demo || s.busy}
        >
          <Bell />
          <span className="flex">
            Class reminders
            <small>{s.demo ? 'Available after sign-in' : '10 min before class · Next 7 days'}</small>
          </span>
          <i className={'toggle ' + (data.reminders ? 'on' : '')} />
        </button>
        <div className="row">
          <WifiOff />
          <span className="flex">
            Offline attendance<small>{data.history.length} daily records on this device</small>
          </span>
        </div>
        <button className="row" onClick={() => show(!credits)}>
          <NotebookTabs />
          <span className="flex">
            About this app<small>Student Portal · 0.1.0</small>
          </span>
          <ChevronRight size={18} />
        </button>
        {credits && (
          <div className="notice">
            <p>
              An unofficial client for SRM University AP. Login and reports connect directly to
              student.srmap.edu.in. The app saves academic records locally. Sign out to clear them.
            </p>
            <pre>{notices}</pre>
          </div>
        )}
      </div>
      {!s.demo && (
        <>
          <SectionTitle>University services</SectionTitle>
          <div className="card list">
            <button className="row" disabled={s.busy} onClick={() => s.open(s.auth)}>
              <ArrowUpRight />
              <span className="flex">
                Open SRM portal<small>Attendance code, feedback and other services</small>
              </span>
              <ChevronRight size={16} />
            </button>
          </div>
        </>
      )}
      {confirm ? (
        <div className="card notice">
          <strong>Clear this device?</strong>
          <p>Saved reports, attendance history and class reminders will be removed.</p>
          <button disabled={s.busy} onClick={s.signOut} className="primary danger">
            Clear and sign out
          </button>
          <button className="secondary" onClick={() => ask(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          className="secondary red"
          disabled={s.busy}
          onClick={() => (s.demo ? s.signOut() : ask(true))}
        >
          <LogOut size={18} />
          {s.demo ? 'Leave demo' : 'Sign out'}
        </button>
      )}
    </>
  );
}
import notices from '../THIRD-PARTY-NOTICES.md?raw';
function PortalApp() {
  const session = useSession();
  if (!session.data) return <Welcome s={session} />;
  const s: View = { ...session, data: session.data };
  const { tab, setTab, data } = s;
  const Screen = { Home: Dashboard, Attendance, Timetable: Schedule, Marks, Profile }[tab];
  return (
    <div className="app">
      {s.demo && (
        <div className="demo">
          Sample data{' '}
          <button onClick={s.signOut}>
            Exit demo <X size={14} />
          </button>
        </div>
      )}
      <header>
        <button className="brand" onClick={() => setTab('Home')}>
          <img src={logo} alt="" />
          Student Portal
        </button>
        <div className="actions">
          {!s.demo && (
            <button
              className="round"
              disabled={s.busy}
              aria-label="Refresh records"
              onClick={() => (s.auth ? s.open() : s.refresh())}
            >
              <RefreshCw className={s.busy ? 'spin' : ''} size={18} />
            </button>
          )}
          <button aria-label="Profile" className="avatar" onClick={() => setTab('Profile')}>
            {initials(data)}
          </button>
        </div>
      </header>
      <main>
        <Message s={s} />
        {s.busy && (
          <div className="sync" role="status">
            Updating from SRM…
          </div>
        )}
        <Screen s={s} />
        {tab === 'Home' && (
          <div className="fine">
            {s.demo ? 'Sample dashboard' : 'Attendance updated ' + stamp(data.updated.attendance)}
          </div>
        )}
      </main>
      <nav>
        {Object.entries(tabs).map(([item, Icon]) => (
          <button
            key={item}
            aria-current={tab === item ? 'page' : undefined}
            onClick={() => setTab(item as Tab)}
          >
            <Icon size={22} />
            {item}
          </button>
        ))}
      </nav>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<PortalApp />);
