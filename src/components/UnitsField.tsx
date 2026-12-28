import { View } from 'react-native';
import { HelperText, TextInput } from 'react-native-paper';
import { parseUnits } from '@/src/lib/money';
import { tabularNums } from '@/src/typography';

/** Campo decimal de participaciones: admite coma o punto (p. ej. 2,34812). Vacío = sin indicar. */
export function UnitsField(p: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const parsed = p.value.trim() === '' ? null : parseUnits(p.value);
  const bad = p.value.trim() !== '' && (parsed === null || parsed <= 0);
  const msg = bad ? (parsed === null ? 'Unidades no válidas' : 'Indica unidades mayores que 0') : p.error;
  return (
    <View>
      <TextInput
        mode="outlined"
        dense
        label={p.label}
        value={p.value}
        onChangeText={p.onChange}
        error={!!msg}
        keyboardType="decimal-pad"
        autoCorrect={false}
        autoCapitalize="none"
        style={tabularNums}
      />
      <HelperText type="error" visible={!!msg}>{msg}</HelperText>
    </View>
  );
}
