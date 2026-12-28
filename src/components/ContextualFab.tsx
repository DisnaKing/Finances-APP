import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, FAB, Portal } from 'react-native-paper';
import { useAppTheme } from '@/src/theme';

export type FabMenuAction = {
  id: string;
  label: string;
  icon: string;
  accessibilityLabel: string;
  onPress: () => void;
};

/**
 * FAB "+" contextual. Si hay varias acciones, abre un diálogo con botones de 48 dp.
 * Una sola acción se ejecuta al pulsar el FAB.
 */
export function ContextualFab({
  accessibilityLabel,
  actions,
  onPress,
}: {
  accessibilityLabel: string;
  actions?: FabMenuAction[];
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const menu = (actions?.length ?? 0) > 1;
  const single = actions?.length === 1 ? actions[0] : undefined;

  const press = () => {
    if (menu) setOpen(true);
    else if (single) single.onPress();
    else onPress?.();
  };

  const run = (action: FabMenuAction) => {
    setOpen(false);
    action.onPress();
  };

  return (
    <>
      <FAB
        icon={open ? 'close' : 'plus'}
        accessibilityLabel={open ? 'Cerrar acciones' : accessibilityLabel}
        accessibilityRole="button"
        accessibilityState={{ expanded: menu ? open : undefined }}
        color={colors.onPrimary}
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={press}
      />
      {menu && (
        <Portal>
          <Dialog visible={open} onDismiss={() => setOpen(false)}>
            <Dialog.Title>Añadir</Dialog.Title>
            <Dialog.Content>
              <View style={styles.actions}>
                {actions!.map((a) => (
                  <Button
                    key={a.id}
                    icon={a.icon}
                    mode="outlined"
                    onPress={() => run(a)}
                    accessibilityLabel={a.accessibilityLabel}
                    style={styles.action}
                    contentStyle={styles.actionContent}
                  >
                    {a.label}
                  </Button>
                ))}
              </View>
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setOpen(false)} accessibilityLabel="Cancelar">Cancelar</Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    borderRadius: 14,
    minWidth: 56,
    minHeight: 56,
  },
  actions: { gap: 8 },
  action: { minHeight: 48 },
  actionContent: { minHeight: 48 },
});
