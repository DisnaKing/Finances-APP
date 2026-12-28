import { ScrollView } from 'react-native';
import { Button, Dialog, List } from 'react-native-paper';

/** Elige meta, activo o deuda cuando el FAB puede actuar sobre varios. */
export function PickTargetDialog({
  title,
  items,
  onPick,
  onClose,
}: {
  title: string;
  items: { id: number; name: string }[];
  onPick: (id: number) => void;
  onClose: () => void;
}) {
  return (
    <Dialog visible onDismiss={onClose}>
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView>
          {items.map((item) => (
            <List.Item
              key={item.id}
              title={item.name}
              onPress={() => onPick(item.id)}
              accessibilityRole="button"
              accessibilityLabel={item.name}
              style={{ minHeight: 48 }}
            />
          ))}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={onClose} accessibilityLabel="Cancelar">Cancelar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}
