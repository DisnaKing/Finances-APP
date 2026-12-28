import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { MonthSelector } from '@/src/components/MonthSelector';
import { useMonth } from '@/src/components/MonthContext';
import { CategoryBadge, EmptyState, SignedFigure } from '@/src/components/cards';
import { AddExpenseFab, Bar, FitText, HeroCard, useFigureStyle } from '@/src/components/ui';
import { MONTH_BLOCKS, groupExpenses } from '@/src/lib/categoryStyle';
import { shareOf } from '@/src/lib/charts';
import { currentPatrimonio, ensureIncomes, listExpenses, monthInput } from '@/src/db/queries';
import type { Expense } from '@/src/db/queries';
import { monthSummary } from '@/src/lib/calc';
import { formatMoney, formatPct, formatSignedMoney } from '@/src/lib/money';
import { toneColor, useAppTheme } from '@/src/theme';
import { tabularNums } from '@/src/typography';

type Summary = ReturnType<typeof monthSummary>;
type Patrimonio = Awaited<ReturnType<typeof currentPatrimonio>>;

export default function Inicio() {
  const db = useSQLiteContext();
  const { month } = useMonth();
  const theme = useAppTheme();
  const figure = useFigureStyle();
  const [s, setS] = useState<Summary | null>(null);
  const [pat, setPat] = useState<Patrimonio | null>(null);
  const [exps, setExps] = useState<Expense[]>([]);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        try {
          await ensureIncomes(db, month);
          const [input, patrimonio, expenses] = await Promise.all([
            monthInput(db, month),
            currentPatrimonio(db),
            listExpenses(db, month),
          ]);
          if (live) {
            setS(monthSummary(input));
            setPat(patrimonio);
            setExps(expenses);
          }
        } catch (e) {
          console.error(e);
        }
      })();
      return () => {
        live = false;
      };
    }, [db, month]),
  );

  const cur = pat?.currency ?? '€';
  const m = (cents: number) => formatMoney(cents, cur);
  const c = theme.colors;
  const ratio = (x: number) => (s && s.income > 0 ? shareOf(x, s.income) : 0);
  const blockMax = s ? Math.max(s.income, ...MONTH_BLOCKS.map((b) => s[b.key]), 1) : 1;
  const groups = groupExpenses(exps);
  const expenseMax = Math.max(1, ...groups.map((g) => g.amount));
  const monthEmpty = s !== null && s.income === 0 && s.spent === 0 && s.saved === 0 && s.invested === 0 && s.debtPaid === 0;

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <MonthSelector />
        {s && (
          <>
            <HeroCard style={styles.hero}>
              <Text variant="labelLarge" allowFontScaling style={{ color: c.onHeroMuted }}>Restante del mes</Text>
              <SignedFigure cents={s.remaining} currency={cur} onHero size={34} fill />
              <Bar progress={ratio(Math.max(0, s.remaining))} height={8} color={c.heroAccent} track={c.heroTrack} />
              {s.income > 0 && (
                <Text variant="bodyMedium" allowFontScaling style={[tabularNums, { color: c.onHeroMuted }]}>
                  Queda el {formatPct(ratio(s.remaining), false)} de los ingresos
                </Text>
              )}
            </HeroCard>

            {pat && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Patrimonio total ${formatSignedMoney(pat.total, cur)}. Abrir Patrimonio`}
                onPress={() => router.navigate('/patrimonio')}
                style={({ pressed }) => [
                  styles.pat,
                  { backgroundColor: c.elevation.level1, borderColor: c.outlineVariant, opacity: pressed ? 0.88 : 1 },
                ]}
              >
                <View style={styles.patHead}>
                  <CategoryBadge icon="wallet" color={c.primary} />
                  <View style={styles.flex}>
                    <Text variant="titleMedium" allowFontScaling>Patrimonio total</Text>
                    <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>
                      Ahorros, inversiones y cuenta del banco
                    </Text>
                  </View>
                </View>
                <FitText size={28} style={[figure, { color: toneColor(pat.total, c) }]}>
                  {formatSignedMoney(pat.total, cur)}
                </FitText>
              </Pressable>
            )}

            <View style={styles.tiles}>
              {[
                { label: 'Ingresos', value: s.income },
                { label: 'Gastado', value: s.spent },
                { label: 'Ahorro + inv.', value: s.saved + s.invested },
              ].map((t) => (
                <View key={t.label} style={[styles.tile, { backgroundColor: c.elevation.level1, borderColor: c.outlineVariant }]}>
                  <Text variant="labelLarge" allowFontScaling style={{ color: c.onSurfaceVariant }}>{t.label}</Text>
                  <FitText size={18} style={figure}>{m(t.value)}</FitText>
                </View>
              ))}
            </View>

            {monthEmpty ? (
              <EmptyState
                icon="calendar-blank"
                title="Mes sin movimientos"
                message="Cuando apuntes un ingreso o un gasto verás aquí el desglose."
                actionLabel="Añadir gasto"
                onAction={() => router.navigate('/gasto')}
              />
            ) : (
              <>
                <Text variant="titleMedium" allowFontScaling style={styles.title}>Desglose del mes</Text>
                {MONTH_BLOCKS.map((b) => (
                  <View key={b.key} style={[styles.block, { backgroundColor: c.elevation.level1, borderColor: c.outlineVariant }]}>
                    <View style={styles.blockHead}>
                      <CategoryBadge icon={b.icon} color={b.color} />
                      <Text variant="titleMedium" allowFontScaling style={styles.flex}>{b.label}</Text>
                      <Text variant="titleMedium" allowFontScaling style={tabularNums}>{m(s[b.key])}</Text>
                    </View>
                    <Bar progress={shareOf(s[b.key], blockMax)} height={8} color={b.color} track={c.outlineVariant} />
                  </View>
                ))}

                <Text variant="titleMedium" allowFontScaling style={styles.title}>Por categoría</Text>
                {groups.length === 0 ? (
                  <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>
                    Este mes no hay gastos por categoría.
                  </Text>
                ) : (
                  groups.map((g) => (
                    <View key={`${g.id ?? 'none'}`} style={[styles.block, { backgroundColor: c.elevation.level1, borderColor: c.outlineVariant }]}>
                      <View style={styles.blockHead}>
                        <CategoryBadge icon={g.icon} color={g.color} />
                        <Text variant="titleMedium" allowFontScaling style={styles.flex}>{g.name}</Text>
                        <Text variant="titleMedium" allowFontScaling style={tabularNums}>{m(g.amount)}</Text>
                      </View>
                      <Bar progress={shareOf(g.amount, expenseMax)} height={8} color={g.color} track={c.outlineVariant} />
                    </View>
                  ))
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      <AddExpenseFab />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flex: 1, marginBottom: 80 },
  content: { padding: 16, paddingBottom: 24 },
  hero: { marginTop: 8, gap: 8 },
  pat: { marginTop: 10, borderWidth: 1, borderRadius: 14, padding: 14, gap: 8, minHeight: 48 },
  patHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tile: { flex: 1, minWidth: 0, minHeight: 72, borderRadius: 14, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 12, gap: 6, justifyContent: 'center' },
  title: { marginTop: 22, marginBottom: 8 },
  block: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10, gap: 10 },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
