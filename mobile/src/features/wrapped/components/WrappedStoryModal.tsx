import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { Text } from '@/shared/ui/Text';
import { AlertTriangle, Flame, Pause, Play, Share2, Sparkles, Trophy, X, Zap } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import type { WrappedStats } from '../lib/wrappedStats';

const SLIDE_COUNT = 6;
const SLIDE_DURATION_MS = 4800;

interface SlideTheme {
  top: string;
  mid: string;
  bottom: string;
  orbA: string;
  orbB: string;
  accent: string;
}

const SLIDE_THEMES: SlideTheme[] = [
  { top: '#0B1120', mid: '#1E1B4B', bottom: '#2563EB', orbA: '#60A5FA', orbB: '#A855F7', accent: '#93C5FD' },
  { top: '#061529', mid: '#0C4A6E', bottom: '#0284C7', orbA: '#38BDF8', orbB: '#2DD4BF', accent: '#7DD3FC' },
  { top: '#062019', mid: '#065F46', bottom: '#047857', orbA: '#34D399', orbB: '#FBBF24', accent: '#6EE7B7' },
  { top: '#1E0B36', mid: '#581C87', bottom: '#7E22CE', orbA: '#E879F9', orbB: '#60A5FA', accent: '#F0ABFC' },
  { top: '#210B14', mid: '#881337', bottom: '#EA580C', orbA: '#FB7185', orbB: '#FBBF24', accent: '#FDBA74' },
  { top: '#050816', mid: '#172554', bottom: '#312E81', orbA: '#3B82F6', orbB: '#8B5CF6', accent: '#93C5FD' },
];

const RISK_THEME: SlideTheme = {
  top: '#23070D',
  mid: '#7F1D1D',
  bottom: '#C2410C',
  orbA: '#FB7185',
  orbB: '#F59E0B',
  accent: '#FDE68A',
};

interface WrappedStoryModalProps {
  visible: boolean;
  stats: WrappedStats;
  onClose: () => void;
}

export function WrappedStoryModal({ visible, stats, onClose }: WrappedStoryModalProps) {
  if (!visible) return null;
  return <WrappedStoryDeck stats={stats} onClose={onClose} />;
}

function WrappedStoryDeck({ stats, onClose }: { stats: WrappedStats; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const posterRef = useRef<ComponentRef<typeof View> | null>(null);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [sharing, setSharing] = useState(false);

  const [progress] = useState(() => new Animated.Value(0));
  const [enter] = useState(() => new Animated.Value(0));
  const [floatAnim] = useState(() => new Animated.Value(0));
  const [spinAnim] = useState(() => new Animated.Value(0));

  const elapsedRef = useRef(0);
  const startedAtRef = useRef(0);
  const pausedRef = useRef(false);
  const isPlaying = !paused && !holding && !sharing;

  const theme = index === 2 && stats.closestShaveIsRisk ? RISK_THEME : SLIDE_THEMES[index];

  const goTo = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(SLIDE_COUNT - 1, nextIdx));
    elapsedRef.current = 0;
    progress.setValue(0);
    setIndex(clamped);
  }, [progress]);

  const goNext = useCallback(() => {
    if (index < SLIDE_COUNT - 1) goTo(index + 1);
  }, [goTo, index]);

  const goPrev = useCallback(() => {
    if (index > 0) goTo(index - 1);
  }, [goTo, index]);

  // Ambient floating orb + ring motion for video-style feel
  useEffect(() => {
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, { toValue: 1, duration: 18000, easing: Easing.linear, useNativeDriver: true })
    );
    floatLoop.start();
    spinLoop.start();
    return () => {
      floatLoop.stop();
      spinLoop.stop();
    };
  }, [floatAnim, spinAnim]);

  // Per-slide kinetic entrance animation
  useEffect(() => {
    enter.setValue(0);
    const anim = Animated.spring(enter, {
      toValue: 1,
      tension: 65,
      friction: 9,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [enter, index]);

  // Auto-advancing story progress bar with exact millisecond pause/resume
  useEffect(() => {
    pausedRef.current = !isPlaying;
    if (!isPlaying) return;
    if (index === SLIDE_COUNT - 1) {
      progress.setValue(1);
      return;
    }

    const remaining = Math.max(0, SLIDE_DURATION_MS - elapsedRef.current);
    progress.setValue(elapsedRef.current / SLIDE_DURATION_MS);
    startedAtRef.current = Date.now();

    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: remaining,
      easing: Easing.linear,
      useNativeDriver: false,
    });

    anim.start(({ finished }) => {
      if (finished && !pausedRef.current) {
        elapsedRef.current = 0;
        progress.setValue(0);
        setIndex(curr => (curr < SLIDE_COUNT - 1 ? curr + 1 : curr));
      }
    });

    return () => {
      const delta = Date.now() - startedAtRef.current;
      elapsedRef.current = Math.min(SLIDE_DURATION_MS, elapsedRef.current + Math.max(0, delta));
      anim.stop();
    };
  }, [index, isPlaying, progress]);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedAtRef = useRef(0);

  const handleTouchStart = useCallback((x: number, y: number) => {
    touchStartRef.current = { x, y };
  }, []);

  const handleTouchEnd = useCallback((x: number, y: number) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swipedAtRef.current = Date.now();
      if (dx < 0) goNext();
      else goPrev();
    }
  }, [goNext, goPrev]);

  const handleTapPrev = useCallback(() => {
    if (Date.now() - swipedAtRef.current < 320) return;
    goPrev();
  }, [goPrev]);

  const handleTapNext = useCallback(() => {
    if (Date.now() - swipedAtRef.current < 320) return;
    goNext();
  }, [goNext]);

  const sharePoster = async () => {
    if (sharing) return;
    setSharing(true);
    const summaryText = [
      `${stats.firstName}'s SRMAP Semester Wrapped`,
      `Archetype: ${stats.archetype.label}`,
      `Hours survived: ${stats.estimatedHours} hrs (${stats.totalPresent}/${stats.totalConducted})`,
      `Overall attendance: ${stats.overallPct}%`,
      stats.closestShave ? `Closest shave: ${stats.closestShave.name} (${stats.closestShave.pct}%)` : null,
      stats.bestSubject ? `MVP subject: ${stats.bestSubject.name} (${stats.bestSubject.pct}%)` : null,
      stats.cgpa ? `CGPA: ${stats.cgpa}` : null,
    ].filter(Boolean).join('\n');

    try {
      const node = posterRef.current;
      const canShareFile = await Sharing.isAvailableAsync();
      if (node && canShareFile) {
        const uri = await captureRef(node, { format: 'png', quality: 0.95 });
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Share Semester Wrapped',
          UTI: 'public.png',
        });
      } else {
        await Share.share({ message: summaryText });
      }
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return;
      try {
        await Share.share({ message: summaryText });
      } catch {
        toast.error('Could not share Semester Wrapped right now.');
      }
    } finally {
      setSharing(false);
    }
  };

  const orbAY = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [-18, 22] });
  const orbAX = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [-10, 16] });
  const orbBY = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [20, -24] });
  const orbScale = floatAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.94, 1.08, 0.94] });
  const spinDeg = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const slideTranslateY = enter.interpolate({ inputRange: [0, 1], outputRange: [34, 0] });
  const slideScale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const badgeOpacity = enter.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.7, 1] });

  const ringSize = Math.min(width * 0.54, 210);
  const strokeW = 14;
  const radius = (ringSize - strokeW) / 2;
  const circum = 2 * Math.PI * radius;
  const dashOffset = circum - (circum * Math.max(0, Math.min(100, stats.overallPct))) / 100;

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View
        style={styles.root}
        onTouchStart={e => handleTouchStart(e.nativeEvent.pageX, e.nativeEvent.pageY)}
        onTouchEnd={e => handleTouchEnd(e.nativeEvent.pageX, e.nativeEvent.pageY)}
      >
        {/* Animated full-bleed SVG gradient backdrop */}
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="wrappedBg" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={theme.top} />
              <Stop offset="0.52" stopColor={theme.mid} />
              <Stop offset="1" stopColor={theme.bottom} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={width} height={height} fill="url(#wrappedBg)" />
        </Svg>

        {/* Kinetic ambient floating orbs */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.orbA,
            { backgroundColor: theme.orbA, transform: [{ translateX: orbAX }, { translateY: orbAY }, { scale: orbScale }] },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.orbB,
            { backgroundColor: theme.orbB, transform: [{ translateY: orbBY }, { scale: orbScale }] },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.haloRing, { borderColor: `${theme.accent}33`, transform: [{ rotate: spinDeg }] }]}
        />

        {/* Tap zones for video-style prev / next / hold-to-pause */}
        {index < SLIDE_COUNT - 1 ? (
          <View style={styles.tapLayer} pointerEvents="box-none">
            <Pressable
              style={styles.tapLeft}
              onPress={handleTapPrev}
              onLongPress={() => setHolding(true)}
              onPressOut={() => setHolding(false)}
              delayLongPress={180}
              accessibilityLabel="Previous story slide"
            />
            <Pressable
              style={styles.tapRight}
              onPress={handleTapNext}
              onLongPress={() => setHolding(true)}
              onPressOut={() => setHolding(false)}
              delayLongPress={180}
              accessibilityLabel="Next story slide"
            />
          </View>
        ) : null}

        {/* Top progress bars & controls */}
        <View style={[styles.topChrome, { paddingTop: Math.max(insets.top, 16) + 6 }]}>
          <View style={styles.progressRow}>
            {Array.from({ length: SLIDE_COUNT }).map((_, i) => (
              <View key={i} style={styles.progressTrack}>
                {i < index ? (
                  <View style={[styles.progressFill, styles.progressFull]} />
                ) : i === index ? (
                  <Animated.View
                    style={[
                      styles.progressFill,
                      {
                        width: progress.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0%', '100%'],
                        }),
                      },
                    ]}
                  />
                ) : null}
              </View>
            ))}
          </View>

          <View style={styles.controlsRow}>
            <View style={styles.brandChip}>
              <Sparkles size={13} color={theme.accent} />
              <Text style={styles.brandChipText}>SEMESTER WRAPPED</Text>
            </View>
            <View style={styles.topBtns}>
              {index < SLIDE_COUNT - 1 ? (
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => setPaused(p => !p)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={paused ? 'Play story' : 'Pause story'}
                >
                  {paused ? <Play size={16} color="#FFFFFF" /> : <Pause size={16} color="#FFFFFF" />}
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close Semester Wrapped"
              >
                <X size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Main animated slide content */}
        <Animated.View
          pointerEvents={index === SLIDE_COUNT - 1 ? 'box-none' : 'none'}
          style={[
            styles.slideStage,
            {
              paddingBottom: Math.max(insets.bottom, 20) + 18,
              opacity: badgeOpacity,
              transform: [{ translateY: slideTranslateY }, { scale: slideScale }],
            },
          ]}
        >
          {index === 0 ? (
            <View style={styles.centerCard}>
              <View style={[styles.iconBadge, { borderColor: `${theme.accent}66` }]}>
                <Sparkles size={34} color={theme.accent} />
              </View>
              <Text style={styles.eyebrow}>{stats.semesterLabel.toUpperCase()}</Text>
              <Text style={styles.heroTitle}>{stats.firstName},{'\n'}your semester{'\n'}in motion.</Text>
              <View style={styles.pillRow}>
                <View style={styles.glassPill}>
                  <Text style={styles.glassPillText}>{stats.subjectCount} Subjects</Text>
                </View>
                <View style={styles.glassPill}>
                  <Text style={styles.glassPillText}>{stats.totalConducted} Classes</Text>
                </View>
              </View>
              <Text style={styles.hintSub}>Tap right to skip · Hold anywhere to pause</Text>
            </View>
          ) : null}

          {index === 1 ? (
            <View style={styles.centerCard}>
              <Text style={styles.eyebrow}>LECTURE HALL MARATHON</Text>
              <View style={styles.ringWrap}>
                <Svg width={ringSize} height={ringSize}>
                  <Circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth={strokeW}
                    fill="none"
                  />
                  <Circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    stroke={theme.accent}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    strokeDasharray={`${circum} ${circum}`}
                    strokeDashoffset={dashOffset}
                    rotation="-90"
                    origin={`${ringSize / 2}, ${ringSize / 2}`}
                    fill="none"
                  />
                </Svg>
                <View style={styles.ringCenter}>
                  <Text style={styles.giantNum}>{stats.estimatedHours}</Text>
                  <Text style={styles.ringUnit}>HOURS</Text>
                </View>
              </View>
              <Text style={styles.slideHeading}>survived on campus</Text>
              <View style={styles.tripleRow}>
                <View style={styles.miniGlass}>
                  <Text style={styles.miniVal}>{stats.totalPresent}</Text>
                  <Text style={styles.miniLbl}>Present</Text>
                </View>
                <View style={styles.miniGlass}>
                  <Text style={styles.miniVal}>{stats.overallPct}%</Text>
                  <Text style={styles.miniLbl}>Overall</Text>
                </View>
                <View style={styles.miniGlass}>
                  <Text style={styles.miniVal}>{stats.totalOdMl}</Text>
                  <Text style={styles.miniLbl}>OD / ML</Text>
                </View>
              </View>
            </View>
          ) : null}

          {index === 2 ? (
            <View style={styles.centerCard}>
              <View style={[styles.iconBadge, { borderColor: `${theme.accent}66` }]}>
                {stats.closestShaveIsRisk ? (
                  <AlertTriangle size={34} color={theme.accent} />
                ) : (
                  <Zap size={34} color={theme.accent} />
                )}
              </View>
              <Text style={styles.eyebrow}>{stats.closestShaveIsRisk ? 'RED ALERT WATCHLIST' : 'CLOSEST SHAVE'}</Text>
              {stats.closestShave ? (
                <>
                  <Text style={styles.megaPct}>{stats.closestShave.pct}%</Text>
                  <Text style={styles.slideHeading}>{stats.closestShave.name}</Text>
                  <View style={styles.glassBanner}>
                    <Text style={styles.glassBannerText}>
                      {stats.closestShaveIsRisk
                        ? `${Math.max(0, 75 - stats.closestShave.pct).toFixed(1)}% below 75% — comeback time!`
                        : `${(stats.closestShave.pct - 75).toFixed(1)}% above the danger line. Clutch!`}
                    </Text>
                  </View>
                  <Text style={styles.subCopy}>
                    {stats.closestShave.present} attended out of {stats.closestShave.conducted} ({stats.closestShave.code})
                  </Text>
                </>
              ) : (
                <Text style={styles.slideHeading}>Sync attendance to see your closest shave</Text>
              )}
            </View>
          ) : null}

          {index === 3 ? (
            <View style={styles.centerCard}>
              <View style={[styles.iconBadge, { borderColor: `${theme.accent}66` }]}>
                <Trophy size={34} color={theme.accent} />
              </View>
              <Text style={styles.eyebrow}>STRONGEST FLEX</Text>
              {stats.bestSubject ? (
                <>
                  <Text style={styles.megaPct}>{stats.bestSubject.pct}%</Text>
                  <Text style={styles.slideHeading}>{stats.bestSubject.name}</Text>
                  <Text style={styles.subCopy}>
                    {stats.bestSubject.present}/{stats.bestSubject.conducted} classes locked in
                  </Text>
                </>
              ) : (
                <Text style={styles.slideHeading}>No attendance MVP yet</Text>
              )}
              {stats.bestInternal ? (
                <View style={styles.glassBanner}>
                  <Text style={styles.glassBannerText}>
                    Top Internal: {stats.bestInternal.name} · {stats.bestInternal.obtained}/{stats.bestInternal.max} ({stats.bestInternal.pct}%)
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {index === 4 ? (
            <View style={styles.centerCard}>
              <View style={[styles.iconBadge, { borderColor: `${theme.accent}66` }]}>
                <Flame size={34} color={theme.accent} />
              </View>
              <Text style={styles.eyebrow}>BUNKS & SCOREBOARD</Text>
              <Text style={styles.megaPct}>{stats.totalAbsent}</Text>
              <Text style={styles.slideHeading}>total classes skipped</Text>
              {stats.topBunked ? (
                <View style={styles.glassBanner}>
                  <Text style={styles.glassBannerText}>
                    Most skipped: {stats.topBunked.name} ({stats.topBunked.absent} classes)
                  </Text>
                </View>
              ) : (
                <View style={styles.glassBanner}>
                  <Text style={styles.glassBannerText}>Zero bunks recorded. Pure discipline.</Text>
                </View>
              )}
              <View style={styles.pillRow}>
                <View style={styles.glassPill}>
                  <Text style={styles.glassPillText}>{stats.safeCount} Safe</Text>
                </View>
                <View style={styles.glassPill}>
                  <Text style={styles.glassPillText}>{stats.atRiskCount} Below 75%</Text>
                </View>
                {stats.cgpa ? (
                  <View style={[styles.glassPill, styles.cgpaPill]}>
                    <Text style={styles.glassPillText}>CGPA {stats.cgpa}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {index === 5 ? (
            <View style={styles.posterStage}>
              <View ref={posterRef} collapsable={false} style={styles.posterCard}>
                <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
                  <Defs>
                    <LinearGradient id="posterGrad" x1="0" y1="0" x2="1" y2="1">
                      <Stop offset="0" stopColor="#0F172A" />
                      <Stop offset="0.55" stopColor="#1E3A8A" />
                      <Stop offset="1" stopColor="#581C87" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="100%" height="100%" rx="26" fill="url(#posterGrad)" />
                </Svg>

                <View style={styles.posterInner}>
                  <View style={styles.posterHead}>
                    <View>
                      <Text style={styles.posterEyebrow}>SEMESTER WRAPPED</Text>
                      <Text style={styles.posterName} numberOfLines={1}>{stats.studentName}</Text>
                      <Text style={styles.posterMeta}>{stats.registerNo} · {stats.semesterLabel}</Text>
                    </View>
                    <View style={styles.posterMark}>
                      <Sparkles size={18} color="#93C5FD" />
                    </View>
                  </View>

                  <View style={styles.archetypeBox}>
                    <Text style={styles.archetypeLabel}>{stats.archetype.label}</Text>
                    <Text style={styles.archetypeTag}>{stats.archetype.tagline}</Text>
                  </View>

                  <View style={styles.bentoGrid}>
                    <View style={styles.bentoCell}>
                      <Text style={styles.bentoVal}>{stats.estimatedHours}h</Text>
                      <Text style={styles.bentoLbl}>Hours Survived</Text>
                    </View>
                    <View style={styles.bentoCell}>
                      <Text style={styles.bentoVal}>{stats.overallPct}%</Text>
                      <Text style={styles.bentoLbl}>Overall</Text>
                    </View>
                    <View style={styles.bentoCell}>
                      <Text style={styles.bentoVal}>{stats.totalAbsent}</Text>
                      <Text style={styles.bentoLbl}>Bunks Taken</Text>
                    </View>
                    <View style={styles.bentoCell}>
                      <Text style={styles.bentoVal}>{stats.cgpa ?? `${stats.safeCount}/${stats.subjectCount}`}</Text>
                      <Text style={styles.bentoLbl}>{stats.cgpa ? 'CGPA' : 'Safe Subjects'}</Text>
                    </View>
                  </View>

                  {stats.bestSubject ? (
                    <View style={styles.posterLine}>
                      <Text style={styles.posterLineLbl}>MVP</Text>
                      <Text style={styles.posterLineVal} numberOfLines={1}>
                        {stats.bestSubject.name} · {stats.bestSubject.pct}%
                      </Text>
                    </View>
                  ) : null}
                  {stats.closestShave ? (
                    <View style={styles.posterLine}>
                      <Text style={styles.posterLineLbl}>{stats.closestShaveIsRisk ? 'WATCH' : 'CLOSEST'}</Text>
                      <Text style={styles.posterLineVal} numberOfLines={1}>
                        {stats.closestShave.name} · {stats.closestShave.pct}%
                      </Text>
                    </View>
                  ) : null}

                  <Text style={styles.posterBrand}>SRMAP Student Portal</Text>
                </View>
              </View>

              <View style={styles.posterActions}>
                <TouchableOpacity style={styles.replayBtn} activeOpacity={0.82} onPress={() => goTo(0)} accessibilityRole="button">
                  <Text style={styles.replayText}>Replay</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.shareBtn, sharing && { opacity: 0.7 }]}
                  activeOpacity={0.84}
                  onPress={() => void sharePoster()}
                  disabled={sharing}
                  accessibilityRole="button"
                >
                  {sharing ? (
                    <ActivityIndicator color="#0F172A" size="small" />
                  ) : (
                    <>
                      <Share2 size={17} color="#0F172A" />
                      <Text style={styles.shareText}>SHARE STORY</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </Animated.View>

        {/* Bottom slide indicator dot row */}
        {index < SLIDE_COUNT - 1 ? (
          <View style={[styles.footerRow, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]} pointerEvents="none">
            <Text style={styles.footerText}>
              {paused || holding ? 'PAUSED' : `${index + 1} / ${SLIDE_COUNT}`}
            </Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#050816', overflow: 'hidden' },
  orbA: { position: 'absolute', top: 90, right: -80, width: 260, height: 260, borderRadius: 130, opacity: 0.24 },
  orbB: { position: 'absolute', bottom: 80, left: -90, width: 280, height: 280, borderRadius: 140, opacity: 0.22 },
  haloRing: { position: 'absolute', top: '26%', left: '50%', marginLeft: -155, width: 310, height: 310, borderRadius: 155, borderWidth: 1.5, borderStyle: 'dashed' },
  tapLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row', zIndex: 5 },
  tapLeft: { flex: 1 },
  tapRight: { flex: 2 },
  topChrome: { paddingHorizontal: 14, gap: 12, zIndex: 20 },
  progressRow: { flexDirection: 'row', gap: 5 },
  progressTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.26)', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#FFFFFF', borderRadius: 2 },
  progressFull: { width: '100%' },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  brandChipText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700', letterSpacing: 0.8 },
  topBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  slideStage: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, zIndex: 10 },
  centerCard: { width: '100%', alignItems: 'center', gap: 14 },
  iconBadge: { width: 78, height: 78, borderRadius: 39, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  eyebrow: { color: 'rgba(255,255,255,0.78)', fontSize: 12, fontWeight: '700', letterSpacing: 1.4, textAlign: 'center' },
  heroTitle: { color: '#FFFFFF', fontSize: 38, fontWeight: '800', textAlign: 'center', lineHeight: 44, letterSpacing: -0.6 },
  giantNum: { color: '#FFFFFF', fontSize: 54, fontWeight: '800', lineHeight: 60 },
  megaPct: { color: '#FFFFFF', fontSize: 64, fontWeight: '800', lineHeight: 72, letterSpacing: -1 },
  slideHeading: { color: '#FFFFFF', fontSize: 24, fontWeight: '700', textAlign: 'center', lineHeight: 31 },
  subCopy: { color: 'rgba(255,255,255,0.8)', fontSize: 13.5, fontWeight: '500', textAlign: 'center' },
  hintSub: { color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: '500', marginTop: 10 },
  ringWrap: { alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ringUnit: { color: 'rgba(255,255,255,0.82)', fontSize: 12, fontWeight: '700', letterSpacing: 1.6, marginTop: -2 },
  tripleRow: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 6 },
  miniGlass: { flex: 1, backgroundColor: 'rgba(255,255,255,0.13)', borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', paddingVertical: 14, alignItems: 'center', gap: 2 },
  miniVal: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  miniLbl: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '600' },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
  glassPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)' },
  cgpaPill: { backgroundColor: 'rgba(250,204,21,0.22)', borderColor: 'rgba(250,204,21,0.45)' },
  glassPillText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  glassBanner: { width: '100%', paddingHorizontal: 16, paddingVertical: 13, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  glassBannerText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600', textAlign: 'center', lineHeight: 20 },
  posterStage: { width: '100%', gap: 16, zIndex: 25 },
  posterCard: { borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)', shadowColor: '#000000', shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  posterInner: { padding: 20, gap: 14 },
  posterHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  posterEyebrow: { color: '#93C5FD', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  posterName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginTop: 2 },
  posterMeta: { color: 'rgba(255,255,255,0.68)', fontSize: 11, fontWeight: '500', marginTop: 1 },
  posterMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(59,130,246,0.25)', borderWidth: 1, borderColor: 'rgba(147,197,253,0.45)', alignItems: 'center', justifyContent: 'center' },
  archetypeBox: { borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', padding: 13, gap: 3 },
  archetypeLabel: { color: '#FDE68A', fontSize: 13.5, fontWeight: '800', letterSpacing: 0.8 },
  archetypeTag: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '500', lineHeight: 17 },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  bentoCell: { width: '48%', flexGrow: 1, borderRadius: 16, backgroundColor: 'rgba(15,23,42,0.52)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', paddingVertical: 13, paddingHorizontal: 14, gap: 2 },
  bentoVal: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  bentoLbl: { color: 'rgba(255,255,255,0.68)', fontSize: 11, fontWeight: '600' },
  posterLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)' },
  posterLineLbl: { color: '#93C5FD', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  posterLineVal: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600', flex: 1, textAlign: 'right' },
  posterBrand: { color: 'rgba(255,255,255,0.55)', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 4, letterSpacing: 0.5 },
  posterActions: { flexDirection: 'row', gap: 10 },
  replayBtn: { height: 50, paddingHorizontal: 20, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' },
  replayText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  shareBtn: { flex: 1, height: 50, borderRadius: 16, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  shareText: { color: '#0F172A', fontSize: 13, fontWeight: '800', letterSpacing: 0.6 },
  footerRow: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', zIndex: 15 },
  footerText: { color: 'rgba(255,255,255,0.68)', fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
});
