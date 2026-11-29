import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { getReleaseDate } from '../services/tmdbService';
import { nextEvening, releaseNotificationDate } from '../services/notificationService';
import { formatDate } from '../utils/format';
import { colors, spacing, typography } from '../theme';

const pad = (n) => String(n).padStart(2, '0');
const formatTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function ReminderModal({ visible, movie, onClose, onConfirm }) {
  const [mode, setMode] = useState('custom');
  const [date, setDate] = useState(nextEvening());
  const [releaseDate, setReleaseDate] = useState(null);
  const [loadingRelease, setLoadingRelease] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible || !movie) return undefined;

    let cancelled = false;
    setMode('custom');
    setDate(nextEvening());
    setReleaseDate(null);
    setSaving(false);
    setLoadingRelease(true);

    getReleaseDate(movie.movieId)
      .then((iso) => {
        if (!cancelled && iso && iso > todayISO()) setReleaseDate(releaseNotificationDate(iso));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRelease(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, movie]);

  function applyPicked(pickedMode, picked) {
    const next = new Date(date);
    if (pickedMode === 'date') next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
    else next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
    setDate(next);
  }

  function openPicker(pickedMode) {
    DateTimePickerAndroid.open({
      value: date,
      mode: pickedMode,
      is24Hour: true,
      minimumDate: pickedMode === 'date' ? new Date() : undefined,
      onChange: (event, picked) => {
        if (event.type === 'set' && picked) applyPicked(pickedMode, picked);
      },
    });
  }

  async function handleConfirm() {
    const chosen = mode === 'release' ? releaseDate : date;
    if (!chosen || chosen.getTime() <= Date.now()) {
      Alert.alert('Atenção', 'Escolha uma data e hora no futuro.');
      return;
    }
    setSaving(true);
    try {
      await onConfirm({ mode, date: chosen });
    } finally {
      setSaving(false);
    }
  }

  const options = [
    { key: 'custom', label: 'Escolher data e hora', icon: 'time-outline' },
    ...(releaseDate
      ? [
          {
            key: 'release',
            label: 'Quando estrear',
            hint: `${formatDate(releaseDate)} às ${formatTime(releaseDate)}`,
            icon: 'film-outline',
          },
        ]
      : []),
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Criar lembrete</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {movie?.title}
          </Text>

          {options.map((option) => {
            const active = mode === option.key;
            return (
              <Pressable key={option.key} style={[styles.option, active && styles.optionActive]} onPress={() => setMode(option.key)}>
                <Ionicons name={option.icon} size={22} color={active ? colors.primary : colors.textSecondary} />
                <View style={styles.optionText}>
                  <Text style={styles.optionLabel}>{option.label}</Text>
                  {option.hint ? <Text style={styles.optionHint}>{option.hint}</Text> : null}
                </View>
                <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? colors.primary : colors.textSecondary} />
              </Pressable>
            );
          })}

          {loadingRelease && <ActivityIndicator color={colors.primary} style={styles.loader} />}

          {mode === 'custom' &&
            (Platform.OS === 'android' ? (
              <View style={styles.pickers}>
                <Pressable style={[styles.pickerButton, { marginRight: spacing.sm }]} onPress={() => openPicker('date')}>
                  <Ionicons name="calendar-outline" size={20} color={colors.text} />
                  <Text style={styles.pickerText}>{formatDate(date)}</Text>
                </Pressable>
                <Pressable style={styles.pickerButton} onPress={() => openPicker('time')}>
                  <Ionicons name="alarm-outline" size={20} color={colors.text} />
                  <Text style={styles.pickerText}>{formatTime(date)}</Text>
                </Pressable>
              </View>
            ) : (
              <DateTimePicker value={date} mode="datetime" display="spinner" minimumDate={new Date()} themeVariant="dark" onChange={(event, picked) => picked && setDate(picked)} />
            ))}

          <Pressable style={[styles.confirm, saving && { opacity: 0.6 }]} onPress={handleConfirm} disabled={saving}>
            <Text style={styles.confirmText}>{saving ? 'Agendando...' : 'Agendar lembrete'}</Text>
          </Pressable>
          <Pressable style={styles.cancel} onPress={onClose} disabled={saving}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: typography.subtitle,
    fontWeight: 'bold',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: typography.body,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  optionActive: {
    borderColor: colors.primary,
  },
  optionText: {
    flex: 1,
    marginHorizontal: spacing.md,
  },
  optionLabel: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
  },
  optionHint: {
    color: colors.primary,
    fontSize: 12,
    marginTop: 2,
  },
  loader: {
    marginVertical: spacing.sm,
  },
  pickers: {
    flexDirection: 'row',
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  pickerButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderRadius: 10,
    paddingVertical: spacing.md,
  },
  pickerText: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
    marginLeft: spacing.sm,
  },
  confirm: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  confirmText: {
    color: colors.text,
    fontWeight: 'bold',
    fontSize: 16,
  },
  cancel: {
    alignItems: 'center',
    padding: spacing.md,
  },
  cancelText: {
    color: colors.textSecondary,
  },
});

export default ReminderModal;