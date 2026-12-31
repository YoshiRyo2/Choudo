import { StyleSheet, Switch, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';
import { DEV_TOOLS } from '@/utils/dev-tools';

import { Link, quiet } from './body-fields';

const TEST_MODE = 'Test mode: record how clothes really fit, and download the results';

/** What the height page and the men's form have at their foot when there are sizes. */
export interface BodyExtrasProps {
  /** The tee or style other tops are judged against. */
  reference: {
    line: string;
    isSet: boolean;
    onChange: () => void;
    onRemove: () => void;
  };
  onAbout: () => void;
  /** The hidden switch for fit tests, in development and test builds only. */
  testMode?: { on: boolean; onChange: (on: boolean) => void };
}

export function BodyExtras({ reference, onAbout, testMode }: BodyExtrasProps) {
  return (
    <View style={styles.extras}>
      <Text style={styles.title} accessibilityRole="header">
        Your fit reference
      </Text>
      <Text style={quiet.note}>{reference.line}</Text>
      <View style={styles.actions}>
        <Link title={reference.isSet ? 'Change' : 'Add a tee you like'} onPress={reference.onChange} />
        {reference.isSet && <Link title="Remove" onPress={reference.onRemove} />}
      </View>
      <Link title="About Choudo" onPress={onAbout} />
      {DEV_TOOLS && testMode && (
        <View style={styles.testers}>
          <Switch value={testMode.on} onValueChange={testMode.onChange} trackColor={{ true: colors.brand }} accessibilityLabel={TEST_MODE} />
          <Text style={[quiet.note, styles.testMode]}>{TEST_MODE}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  extras: { marginTop: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
  title: { fontFamily: fonts.display, fontSize: 21, lineHeight: 27, marginBottom: 2, color: colors.ink },
  actions: { flexDirection: 'row', gap: 24 },
  testers: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  testMode: { flex: 1 },
});
