import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { MonthSelector } from '@/src/components/MonthSelector';
import { useMonth } from '@/src/components/MonthContext';
import { CategoryBadge, EmptyState, ExpandToggle, GroupedCard, ListRow, SectionHeader, SignedFigure } from '@/src/components/cards';
import { AddExpenseFab, Bar, FitText, HeroCard, useFigureStyle } from '@/src/components/ui';
import { MONTH_BLOCKS, groupExpenses } from '@/src/lib/categoryStyle';
import { shareOf } from '@/src/lib/charts';
import { CATEGORY_PREVIEW, SPACE, previewSlice } from '@/src/lib/layout';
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
  const [showAllCats, setShowAllCats] = useState(false);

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
  const visibleCats = previewSlice(groups, showAllCats, CATEGORY_PREVIEW);
  const monthEmpty = s !== null && s.income === 0 && s.spent === 0 && s.saved === 0 && s.invested === 0 && s.debtPaid === 0;

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <MonthSelector />
        {s && (
          <>
            <HeroCard style={styles.hero}>
              <Text variant="labelLarge" allowFontScaling style={{ color: c.onHeroMuted }}>Restante del mes</Text>
              <SignedFigure cents={s.remaining} currency={cur} onHero size={30} fill />
              <Bar progress={ratio(Math.max(0, s.remaining))} height={6} color={c.heroAccent} track={c.heroTrack} />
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
                <CategoryBadge icon="wallet" color={c.primary} />
                <View style={styles.flex}>
                  <Text variant="titleMedium" allowFontScaling>Patrimonio total</Text>
                  <Text variant="bodySmall" allowFontScaling style={{ color: c.onSurfaceVariant }}>
                    Ahorros, inversiones y cuenta del banco
                  </Text>
                </View>
                <View style={styles.patAmt}>
                  <FitText size={20} style={[figure, { textAlign: 'right', color: toneColor(pat.total, c) }]}>
                    {formatSignedMoney(pat.total, cur)}
                  </FitText>
                </View>
              </Pressable>
            )}

            <View style={styles.tiles}>
              {[
                { label: 'Ingresos', value: s.income },
                { label: 'Gastado', value: s.spent },
                { label: 'Ahorro + inv.', value: s.saved + s.invested },
              ].map((t) => (
                <View key={t.label} style={[styles.tile, { backgroundColor: c.elevation.level1, borderColor: c.outlineVariant }]}>
                  <Text variant="labelMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>{t.label}</Text>
                  <FitText size={16} style={figure}>{m(t.value)}</FitText>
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
                <SectionHeader title="Desglose del mes" />
                <GroupedCard>
                  {MONTH_BLOCKS.map((b) => (
                    <ListRow
                      key={b.key}
                      title={b.label}
                      amount={m(s[b.key])}
                      leading={<CategoryBadge icon={b.icon} color={b.color} />}
                      twoLine
                      footer={<Bar progress={shareOf(s[b.key], blockMax)} height={6} color={b.color} track={c.track} />}
                      accessibilityLabel={`${b.label}, ${m(s[b.key])}`}
                    />
                  ))}
                </GroupedCard>

                <SectionHeader title="Por categoría" />
                {groups.length === 0 ? (
                  <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>
                    Este mes no hay gastos por categoría.
                  </Text>
                ) : (
                  <>
                    <GroupedCard>
                      {visibleCats.map((g) => (
                        <ListRow
                          key={`${g.id ?? 'none'}`}
                          title={g.name}
                          amount={m(g.amount)}
                          leading={<CategoryBadge icon={g.icon} color={g.color} />}
                          twoLine
                          footer={<Bar progress={shareOf(g.amount, expenseMax)} height={6} color={g.color} track={c.track} />}
                          accessibilityLabel={`${g.name}, ${m(g.amount)}`}
                        />
                      ))}
                    </GroupedCard>
                    {groups.length > CATEGORY_PREVIEW ? (
                      <ExpandToggle
                        expanded={showAllCats}
                        onPress={() => setShowAllCats((v) => !v)}
                        label={showAllCats ? 'Ver menos' : 'Ver todas'}
                      />
                    ) : null}
                  </>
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
  scroll: { flex: 1 },
  content: { padding: SPACE.screen, paddingBottom: SPACE.fabClearance },
  hero: { marginTop: 4, gap: 6 },
  pat: {
    marginTop: SPACE.cardGap,
    borderWidth: 1,
    borderRadius: 14,
    padding: SPACE.cardPad,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  patAmt: { maxWidth: '42%', minWidth: 88 },
  tiles: { flexDirection: 'row', gap: SPACE.cardGap, marginTop: SPACE.cardGap },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 2,
    justifyContent: 'center',
  },
});
