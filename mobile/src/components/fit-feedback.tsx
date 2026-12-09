import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import {
  answerFit,
  clearFitAnswer,
  feedbackFor,
  FIT_ANSWER_TEXT,
  FIT_ANSWERS,
  FIT_FEEDBACK_NOTE,
  fitAnswerLine,
  fitQuestion,
  type FitAnswer,
} from '@choudo/core/ui-logic/state/fitFeedback';

import { colors, fonts } from '@/theme';

import { useFitFeedback } from '@/hooks/use-fit-feedback';

import { Button } from './button';
import { ThemedText } from './themed-text';

/**
 * The website's FitFeedback: "How did the M fit?" under Shop, once Shop was tapped for this product (anywhere);
 * then the answer with Change. Nothing until then.
 */
export function FitFeedback({ productId }: { productId: string }) {
  const [list, setList] = useFitFeedback();
  const entry = feedbackFor(list, productId);
  if (!entry) return null;
  const onChange = () => setList(clearFitAnswer(list, productId));
  if (entry.answer !== undefined) {
    return (
      <View style={[styles.frame, styles.answered]}>
        <ThemedText style={styles.line}>{fitAnswerLine(entry.size, entry.answer)}</ThemedText>
        <Button title="Change" variant="quiet" size="sm" onPress={onChange} />
      </View>
    );
  }
  const answer = (a: FitAnswer) => {
    setList(answerFit(list, productId, a, new Date()));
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
