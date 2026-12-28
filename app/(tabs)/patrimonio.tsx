import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SegmentedTabs } from '@/src/components/SegmentedTabs';
import { AhorroScreen } from '@/src/screens/AhorroScreen';
import { InversionScreen } from '@/src/screens/InversionScreen';
import { parsePatrimonioVista, type PatrimonioVista } from '@/src/lib/nav';
import { useAppTheme } from '@/src/theme';

const OPTIONS = [
  { value: 'ahorro' as const, label: 'Ahorro', icon: 'piggy-bank' as const, a11y: 'Ahorro' },
  { value: 'inversion' as const, label: 'Inversión', icon: 'chart-line' as const, a11y: 'Inversión' },
];

export default function Patrimonio() {
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ vista?: string | string[] }>();
  const [vista, setVista] = useState<PatrimonioVista>(() => parsePatrimonioVista(params.vista));

  useEffect(() => {
    if (params.vista !== undefined) setVista(parsePatrimonioVista(params.vista));
  }, [params.vista]);

  const change = (next: PatrimonioVista) => {
    setVista(next);
    router.setParams({ vista: next });
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <SegmentedTabs
        value={vista}
        onChange={change}
        options={OPTIONS}
        accessibilityLabel="Patrimonio: ahorro o inversión"
      />
      <View style={styles.flex}>
        <View
          style={[StyleSheet.absoluteFill, vista !== 'ahorro' && styles.hidden]}
          accessibilityElementsHidden={vista !== 'ahorro'}
          importantForAccessibility={vista === 'ahorro' ? 'auto' : 'no-hide-descendants'}
        >
          <AhorroScreen showFab={vista === 'ahorro'} />
        </View>
        <View
          style={[StyleSheet.absoluteFill, vista !== 'inversion' && styles.hidden]}
          accessibilityElementsHidden={vista !== 'inversion'}
          importantForAccessibility={vista === 'inversion' ? 'auto' : 'no-hide-descendants'}
        >
          <InversionScreen showFab={vista === 'inversion'} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { display: 'none' },
});
