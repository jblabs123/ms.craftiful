import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, errorMessage, tokenStore } from '../api';
import { Button, ErrorText, Field, colors, s } from '../ui';

/** Asked once. The token is stored in secure storage and lasts 7 days. */
export function CodeScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api.access(code);
      if (result.kind !== 'owner') {
        setError('That is a tracking number. Enter your private owner code.');
        return;
      }
      await tokenStore.set(result.token);
      onSignedIn();
    } catch (err) {
      setError(errorMessage(err) === 'No order found with that tracking number.' ? 'That code is not correct.' : errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
        <View style={{ alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Image source={require('../../assets/logo.png')} style={{ width: 110, height: 110, borderRadius: 55, borderWidth: 4, borderColor: colors.orange }} />
          <Text style={s.h1}>ms. Craftiful</Text>
          <Text style={s.muted}>Owner dashboard</Text>
        </View>
        <Field
          label="Private owner code"
          value={code}
          onChangeText={setCode}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={submit}
          returnKeyType="go"
        />
        <ErrorText>{error}</ErrorText>
        <Button title="Open dashboard" onPress={submit} busy={busy} disabled={!code.trim()} />
        <Text style={[s.muted, { textAlign: 'center' }]}>You only need to enter this once on this phone.</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
