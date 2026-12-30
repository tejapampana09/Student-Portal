import { login } from '../../auth/login';
import { post } from '../../client';
import { PortalError } from '../../http/errors';
import { send } from '../../http/send';
import { readCodeReply, submitAttendanceCode, submitAttendanceCodeForAccount } from '../attendanceCode';
import { buildFeedback, checkComment, parseFeedbackPage, RATINGS, readFeedbackReply, submitFeedback } from '../feedback';

jest.mock('../../client', () => ({ post: jest.fn() }));
jest.mock('../../auth/login', () => ({ login: jest.fn() }));
jest.mock('../../http/send', () => ({ send: jest.fn() }));

const mockPost = jest.mocked(post);
const mockLogin = jest.mocked(login);
const mockSend = jest.mocked(send);
const LIST = '<input id="feedbacktype" value="2"><input id="mcontroller" value="7"><table><tr><td class="clsSubject" id="101">CSE 201 Data Structures<font>Dr. Example</font></td></tr><tr><td class="clsSubject" id="102">MAT 112 Algebra</td></tr></table>';
const options = (question: string) => RATINGS.map(({ value }) => `<input class="answers" type="radio" id="${question}-${value}" answervalue="${value}" quesid="${question}" partid="1">`).join('');
const FORM = `<input id="hdnControllerId" value="7"><table><tr class="clsquestions" id="11_1"><td>${options('11')}</td></tr><tr class="clsquestions" id="12_2"><td>${options('12')}</td></tr><tr class="clsquestions" itemid="13_3"><td><textarea quesid="13" partid="6"></textarea></td></tr></table>`;
const RATING = RATINGS[4];
const COMMENT = 'Clear classes & good notes';

beforeEach(() => {
  mockPost.mockReset();
  mockLogin.mockReset();
  mockSend.mockReset();
});

describe('attendance code', () => {
  it.each([
    ['{"resultstatus":"1","result":""}', 'captured'],
    ['{"resultstatus":"0","result":"Attendance captured already"}', 'already'],
    ['{"resultstatus":0,"result":"<b>Wrong Attendance Code</b>"}', 'wrong'],
    ['{"resultstatus":"0","result":"Time is over"}', 'refused'],
    ['<html>Error</html>', 'unreadable']
  ])('reads %s as %s', (text, status) => {
    expect(readCodeReply(text).status).toBe(status);
  });

  it('shows the reason given by the college site', () => {
    expect(readCodeReply('{"resultstatus":"0","result":"Time is over"}').message).toBe('Time is over');
  });

  it('never repeats a code by itself after a connection problem', async () => {
    mockPost.mockResolvedValue('{"resultstatus":"1"}');
    await submitAttendanceCode('ABC1234');
    expect(mockPost).toHaveBeenCalledWith(expect.any(String), { acode: 'ABC1234', dynamiclatdata: 0, dynamiclonxdata: 0, ids: 1 }, { retry: false });
  });

  it('submits for an additional saved account using an isolated login session', async () => {
    mockLogin.mockResolvedValue('JSESS-OTHER');
    mockSend.mockResolvedValue({ status: 200, url: 'https://student.srmap.edu.in', text: '{"resultstatus":"1","result":""}', bytes: null, contentType: 'application/json' });
    const outcome = await submitAttendanceCodeForAccount({ username: 'AP24110010002', password: 'secret' }, 'A123456');
    expect(mockLogin).toHaveBeenCalledWith('AP24110010002', 'secret');
    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ method: 'POST', sessionId: 'JSESS-OTHER', body: expect.stringContaining('acode=A123456') }));
    expect(outcome.status).toBe('captured');
  });
});

describe('feedback', () => {
  it('finds the subjects', () => {
    expect(parseFeedbackPage(LIST)).toEqual({ subjects: [{ id: '101', name: 'CSE 201 Data Structures', faculty: 'Dr. Example' }, { id: '102', name: 'MAT 112 Algebra', faculty: '' }], type: '2', controller: '7' });
  });

  it('answers every question with the chosen rating', () => {
    const body = buildFeedback(FORM, '101', '2', RATING, COMMENT);
    const answers = JSON.parse(body.answers);
    expect(answers).toHaveLength(2);
    expect(answers[0]).toEqual({ questionid: '11', answerid: '11-25', answerdesc: 'Strongly+agree', quesid: '11', partid: '1', answervalue: '25', pointvalue: '5.00' });
    expect(JSON.parse(body.descriptiveanswer)).toEqual([{ questionid: '13', answerdesc: 'Clear+classes & good notes', quesid: '13', partid: '6' }]);
  });

  it('sends nothing when the form cannot be read', async () => {
    mockPost.mockResolvedValue('<p>Closed</p>');
    const page = parseFeedbackPage(LIST);
    const results = await submitFeedback(page, page.subjects.slice(0, 1), RATING, COMMENT, () => undefined);
    expect(results[0].success).toBe(false);
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('continues with the next subject after a failure and reports each one', async () => {
    mockPost.mockResolvedValueOnce(FORM).mockRejectedValueOnce(new PortalError('timeout')).mockResolvedValueOnce(FORM).mockResolvedValueOnce('{"result":"Feedback Completed"}');
    const page = parseFeedbackPage(LIST);
    const seen: boolean[] = [];
    await submitFeedback(page, page.subjects, RATING, COMMENT, result => seen.push(result.success));
    expect(seen).toEqual([false, true]);
  });

  it('counts only a clear confirmation as success', () => {
    expect(readFeedbackReply('{"result":"Feedback Completed"}').success).toBe(true);
    expect(readFeedbackReply('<html></html>').success).toBe(false);
    expect(readFeedbackReply('{"result":"Already submitted"}')).toEqual({ success: false, message: 'Already submitted' });
  });

  it('checks the comment length', () => {
    expect(checkComment('short')).not.toBeNull();
    expect(checkComment(COMMENT)).toBeNull();
  });
});