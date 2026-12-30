import { parse } from 'node-html-parser';
import { post } from '../client';
import { ENDPOINTS } from '../http/endpoints';
import { PortalError, toPortalError } from '../http/errors';
import { clean, parseReply, plain, textOf } from '../http/html';

export interface FeedbackSubject {
  id: string;
  name: string;
  faculty: string;
}

export interface FeedbackPage {
  subjects: FeedbackSubject[];
  type: string;
  controller: string;
}

export interface FeedbackResult {
  subject: FeedbackSubject;
  success: boolean;
  message: string;
}

export const RATINGS = [
  { value: '21', points: '1.00', label: 'Strongly disagree' },
  { value: '22', points: '2.00', label: 'Somewhat disagree' },
  { value: '23', points: '3.00', label: 'Neutral' },
  { value: '24', points: '4.00', label: 'Somewhat agree' },
  { value: '25', points: '5.00', label: 'Strongly agree' }
] as const;

export type Rating = (typeof RATINGS)[number];

const MAX_QUESTIONS = 20;
const MAX_WRITTEN = 5;

export function checkComment(comment: string): string | null {
  const length = comment.trim().length;
  if (length <= 10) return 'The comment must be longer than 10 characters.';
  return length > 500 ? 'The comment must be 500 characters or shorter.' : null;
}

export function parseFeedbackPage(html: string): FeedbackPage {
  const root = parse(html);
  const subjects = root.querySelectorAll('td.clsSubject').flatMap((cell): FeedbackSubject[] => {
    const id = cell.getAttribute('id');
    if (!id) return [];
    const fonts = cell.querySelectorAll('font');
    const faculty = clean(fonts.map(font => font.text).join(' '));
    fonts.forEach(font => font.remove());
    return [{ id, name: textOf(cell) || id, faculty }];
  });
  const value = (id: string) => {
    const field = root.querySelector(`#${id}`);
    return field?.getAttribute('value') ?? field?.querySelector('option[selected]')?.getAttribute('value') ?? field?.querySelector('option')?.getAttribute('value') ?? '';
  };
  return { subjects, type: value('feedbacktype'), controller: value('mcontroller') };
}

export function buildFeedback(html: string, subjectId: string, type: string, rating: Rating, comment: string): Record<string, string> {
  const root = parse(html);
  const questions = root.querySelectorAll('tr.clsquestions');
  const controller = root.querySelector('#hdnControllerId')?.getAttribute('value') ?? '';
  const remarksField = root.querySelector('#txtRemarks');
  const remarks = remarksField?.getAttribute('value') ?? remarksField?.text ?? '';

  const rated = questions.slice(0, MAX_QUESTIONS).filter(question => question.querySelector('input.answers'));
  const answers = rated.flatMap(question => {
    const questionid = question.getAttribute('id')?.replace(/_\d+$/, '');
    const input = question.querySelectorAll('input.answers').find(item => item.getAttribute('answervalue') === rating.value);
    if (!questionid || !input) return [];
    return [{ questionid, answerid: input.getAttribute('id') ?? '', answerdesc: rating.label.replace(' ', '+'), quesid: input.getAttribute('quesid') || questionid, partid: input.getAttribute('partid') ?? '', answervalue: rating.value, pointvalue: rating.points }];
  });
  if (!answers.length || answers.length !== rated.length) throw new PortalError('format', 'The feedback form for this subject could not be read, so nothing was sent.');

  const written = questions.filter(question => question.querySelector('textarea')).slice(0, MAX_WRITTEN).flatMap(question => {
    const area = question.querySelector('textarea');
    const questionid = question.getAttribute('itemid')?.replace(/_\d+$/, '');
    const quesid = area?.getAttribute('quesid');
    return questionid && quesid ? [{ questionid, answerdesc: comment.replace(' ', '+'), quesid, partid: area?.getAttribute('partid') || '6' }] : [];
  });

  return { txtRemarks: remarks, hdnSubjectId: subjectId, hdnControllerId: controller, ids: '2', filter: '', answers: JSON.stringify(answers), descriptiveanswer: JSON.stringify(written), remarks, feedbacktype: type };
}

export function readFeedbackReply(text: string): { success: boolean; message: string } {
  const reply = parseReply(text);
  const result = plain(typeof reply?.result === 'string' ? reply.result : '');
  if (result === 'Feedback Completed') return { success: true, message: 'Submitted' };
  return { success: false, message: result || 'The college site did not confirm this one.' };
}

export async function loadFeedbackPage(): Promise<FeedbackPage> {
  return parseFeedbackPage(await post(ENDPOINTS.feedbackSubjects, { ids: 9 }));
}

export async function submitFeedback(page: FeedbackPage, subjects: FeedbackSubject[], rating: Rating, comment: string, onResult: (result: FeedbackResult) => void): Promise<FeedbackResult[]> {
  const results: FeedbackResult[] = [];
  for (const subject of subjects) {
    let outcome: { success: boolean; message: string };
    try {
      const form = await post(ENDPOINTS.feedbackForm, { ids: 1, filter: subject.id, controller: page.controller });
      const body = buildFeedback(form, subject.id, page.type, rating, comment.trim());
      outcome = readFeedbackReply(await post(ENDPOINTS.feedbackForm, body, { retry: false }));
    } catch (error) {
      const known = toPortalError(error);
      if (known.kind === 'cancelled' || known.kind === 'signedOut') throw known;
      outcome = { success: false, message: known.message };
    }
    const result = { subject, ...outcome };
    results.push(result);
    onResult(result);
  }
  return results;
}