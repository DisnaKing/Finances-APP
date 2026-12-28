import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AnnualView } from '@/src/components/AnnualView';
import { SegmentedTabs } from '@/src/components/SegmentedTabs';
import { TotalView } from '@/src/components/TotalView';
import { useAppTheme } from '@/src/theme';

const OPTIONS = [
  { value: 'anual' as const, label: 'Anual', icon: 'calendar-month' as const, a11y: 'Vista anual' },
  { value: 'total' as const, label: 'Total', icon: 'sigma' as const, a11y: 'Vista total' },
];

export default function Totales() {
  const { colors } = useAppTheme();
  const [tab, setTab] = useState<'anual' | 'total'>('anual');
  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={OPTIONS}
        accessibilityLabel="Totales: anual o total"
      />
      {tab === 'anual' ? <AnnualView /> : <TotalView />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
