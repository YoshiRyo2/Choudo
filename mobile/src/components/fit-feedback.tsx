import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import {
  FIT_ANSWER_TEXT,
  FIT_ANSWERS,
  FIT_FEEDBACK_NOTE,
  fitAnswerLine,
  fitQuestion,
  type FitAnswer,
  type FitFeedback as Entry,
} from '@choudo/core/ui-logic/state/fitFeedback';

import { colors, fonts } from '@/theme';

import { Button } from './button';
import { ThemedText } from './themed-text';

export interface FitFeedbackProps {
  /** What was shopped (Shop was tapped for this product). */
  entry: Entry;
  onAnswer: (answer: FitAnswer) => void;
  onChange: () => void;
}

/** The website's FitFeedback: "How did the M fit?" under Shop, after Shop was tapped; then the answer with Change. */
export function FitFeedback({ entry, onAnswer, onChange }: FitFeedbackProps) {
  if (entry.answer !== undefined) {
    return (
      <View style={[styles.frame, styles.answered]}>
        <ThemedText style={styles.line}>{fitAnswerLine(entry.size, entry.answer)}</ThemedText>
        <Button title="Change" variant="quiet" size="sm" onPress={onChange} />
      </View>
    );
  }
  const answer = (a: FitAnswer) => {
    onAnswer(a);
    // The tapped button is gone: say what replaced it.
    AccessibilityInfo.announceForAccessibility(fitAnswerLine(entry.size, a));
  };
  return (
    <View style={styles.frame} accessibilityRole="radiogroup" accessibilityLabel={fitQuestion(entry.size)}>
      <Text style={styles.question} accessibilityRole="header">
        {fitQuestion(entry.size)}
      </Text>
      <View style={styles.answers}>
        {FIT_ANSWERS.map((a) => (
          // Not buying isn't a fit: a way out, not a fourth size answer.
          <Button key={a} title={FIT_ANSWER_TEXT[a]} variant={a === 'didnt-buy' ? 'quiet' : 'outline'} size="sm" onPress={() => answer(a)} />
        ))}
      </View>
      <ThemedText variant="small" tone="muted">
        {FIT_FEEDBACK_NOTE}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { gap: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line },
  question: { fontFamily: fonts.textBold, fontSize: 16, lineHeight: 23, color: colors.ink },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  answered: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  line: { flexShrink: 1 },
});
