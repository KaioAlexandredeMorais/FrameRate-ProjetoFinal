import { useState } from 'react';
import { View, Text, Image, ScrollView, KeyboardAvoidingView, Platform, Pressable, StyleSheet } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen, AppInput, AppButton } from '../components';
import PasswordInput from '../components/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { authErrorMessage } from '../services/authService';
import { validateLogin } from '../utils/validators';
import { colors, spacing, typography } from '../theme';

const RATE_COLOR = '#FFC83D';

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const insets = useSafeAreaInsets();
  const version = Constants.expoConfig?.version;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    const found = validateLogin({ email, password });
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (e) {
      setFormError(authErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View style={styles.content}>
          <View style={styles.brand}>
            <Image source={require('../../assets/framerate-logo.png')} style={styles.logoImage} resizeMode="contain" />
            <Text style={styles.logoText}>
              <Text style={styles.frame}>Frame</Text>
              <Text style={styles.rate}>Rate</Text>
              <Text style={styles.dot}>.</Text>
            </Text>
          </View>

          <AppInput label="E-mail" value={email} onChangeText={setEmail} error={errors.email} autoCapitalize="none" keyboardType="email-address" placeholder="voce@email.com" />
          <PasswordInput label="Senha" value={password} onChangeText={setPassword} error={errors.password} placeholder="Sua senha" />

          {formError ? (
            <Text style={{ color: colors.error, marginBottom: spacing.md }}>{formError}</Text>
          ) : null}

          <AppButton title="Entrar" onPress={handleLogin} loading={loading} />

          <Pressable onPress={() => navigation.navigate('Register')} style={{ marginTop: spacing.lg }}>
            <Text style={styles.registerText}>
              Não tem conta? <Text style={styles.registerLink}>Cadastre-se</Text>
            </Text>
          </Pressable>
          </View>

          <View style={styles.tmdb}>
            <Text style={styles.tmdbText}>
              This product uses the TMDB API but is not endorsed or certified.
            </Text>
            <Image source={require('../../assets/tmdb-logo.png')} style={styles.tmdbLogo} resizeMode="contain" />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {version ? (
        <Text style={[styles.version, { bottom: insets.bottom + spacing.xs }]} pointerEvents="none">
          v{version}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  version: {
    position: 'absolute',
    right: spacing.md,
    color: colors.textSecondary,
    fontSize: 10,
    opacity: 0.7,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  tmdb: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  tmdbLogo: {
    width: 56,
    height: 24,
    marginBottom: spacing.xs + 2,
  },
  tmdbText: {
    color: colors.textSecondary,
    fontSize: 10,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  brand: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logoImage: {
    width: 93,
    height: 76,
    marginBottom: spacing.sm,
  },
  logoText: {
    color: colors.text,
    fontSize: 32,
    fontWeight: 'bold',
  },
  frame: {
    color: colors.primary,
  },
  rate: {
    color: RATE_COLOR,
  },
  dot: {
    color: colors.primary,
  },
  registerText: {
    color: colors.textSecondary,
    fontSize: typography.body,
    textAlign: 'center',
  },
  registerLink: {
    color: colors.primary,
    fontWeight: 'bold',
  },
});