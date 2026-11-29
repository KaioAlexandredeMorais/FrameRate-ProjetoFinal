import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensurePermission() {
    if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Lembretes',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    } catch (e) {
      console.warn('Canal de notificação não criado, usando o padrão:', e.message);
    }
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export function nextEvening() {
  const date = new Date();
  date.setHours(20, 0, 0, 0);
  if (date.getTime() <= Date.now()) date.setDate(date.getDate() + 1);
  return date;
}

async function scheduleAt({ title, body, date }) {
  const allowed = await ensurePermission();
  if (!allowed) return null;

  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
  return date;
}

// Lembrete em uma data/hora escolhida
export function scheduleMovieReminder(title, date = nextEvening()) {
  return scheduleAt({
    title: 'Hora do cinema 🎬',
    body: `Que tal assistir "${title}" hoje?`,
    date,
  });
}

// Data da notificação de estreia: às 9h do dia de lançamento
export function releaseNotificationDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day, 9, 0, 0, 0);
}

// Avisa no dia da estreia
export function scheduleReleaseReminder(title, date) {
  return scheduleAt({
    title: 'Estreia hoje 🍿',
    body: `"${title}" chega hoje aos cinemas. Bora assistir?`,
    date,
  });
}