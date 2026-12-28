import { View } from 'react-native';
import { HelperText, TextInput } from 'react-native-paper';
import { parseAmount } from '@/src/lib/money';
import { tabularNums } from '@/src/typography';

export function AmountField(p: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  signed?: boolean; // teclado con signo, para saldos que pueden ser negativos
}) {
  const bad = p.value.trim() !== '' && parseAmount(p.value) === null;
  const msg = bad ? 'Importe no válido' : p.error;
  return (
    <View>
      <TextInput
        mode="outlined"
        dense
        label={p.label}
        value={p.value}
        onChangeText={p.onChange}
        error={!!msg}
        keyboardType={p.signed ? 'numbers-and-punctuation' : 'decimal-pad'}
        autoCorrect={false}
        autoCapitalize="none"
        style={tabularNums}
      />
      <HelperText type="error" visible={!!msg}>{msg}</HelperText>
    </View>
  );
}
