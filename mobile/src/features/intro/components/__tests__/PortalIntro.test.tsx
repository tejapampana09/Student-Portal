import { act } from 'react';
import { AccessibilityInfo } from 'react-native';
import { createRoot } from 'test-renderer';
import { INTRO_MS, projectMark } from '../../lib/portalMark';
import { PortalIntro } from '../PortalIntro';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 32, bottom: 16, left: 0, right: 0 }),
}));

describe('launch animation', () => {
  let root: ReturnType<typeof createRoot>;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    root = createRoot();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('finishes after the turn without waiting for a tap', async () => {
    const finish = jest.fn();
    await act(async () => root.render(<PortalIntro active onFinish={finish} />));
    await act(async () => jest.advanceTimersByTime(INTRO_MS - 100));
    expect(finish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(150));
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('does not play when reduced motion is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const finish = jest.fn();
    await act(async () => root.render(<PortalIntro active onFinish={finish} />));
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('releases the screen even if the device never returns a motion preference', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReturnValue(new Promise(() => {}));
    const finish = jest.fn();
    await act(async () => root.render(<PortalIntro active onFinish={finish} />));
    await act(async () => jest.advanceTimersByTime(INTRO_MS + 500));
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('clears the overlay immediately if the user leaves the login route', async () => {
    const finish = jest.fn();
    await act(async () => root.render(<PortalIntro active onFinish={finish} />));
    await act(async () => root.render(<PortalIntro active={false} onFinish={finish} />));
    await act(async () => jest.advanceTimersByTime(3000));
    expect(root.container.children).toHaveLength(0);
    expect(finish).toHaveBeenCalledTimes(1);
  });
});

test('the five logo strokes rotate in depth and settle in their original shape', () => {
  const start = projectMark(0);
  const turn = projectMark(475);
  expect(turn.face.match(/M/g)).toHaveLength(5);
  expect(turn.sides.join('')).toContain('L');
  expect(turn.face).not.toEqual(start.face);
  expect(projectMark(INTRO_MS)).toEqual(start);
});
