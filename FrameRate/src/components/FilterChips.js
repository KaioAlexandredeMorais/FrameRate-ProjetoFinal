import { ScrollView, Pressable, Text, StyleSheet } from 'react-native';
import { colors, spacing } from '../theme';

function FilterChips({ options, selected, onSelect, style }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.scroll, style]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {options.map((option) => {
        const active = option.value === selected;
        return (
          <Pressable key={String(option.value)} onPress={() => onSelect(option.value)} style={[styles.chip, active && styles.chipActive]}>
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    marginBottom: spacing.sm,
  },
  content: {
    alignItems: 'center',
    paddingRight: spacing.md,
  },
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
    marginRight: spacing.sm,
  },
  chipActive: {
    backgroundColor: 'rgba(52, 184, 120, 0.16)',
    borderColor: colors.primary,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  labelActive: {
    color: colors.primary,
  },
});

export default FilterChips;