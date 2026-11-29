import { useEffect, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen, EmptyState, Loading, ReviewCard, WatchlistItem, PosterThumb } from '../components';
import { useMovies } from '../context/MoviesContext';
import ReminderModal from '../components/ReminderModal';
import { scheduleMovieReminder, scheduleReleaseReminder } from '../services/notificationService';
import { formatDate } from '../utils/format';
import { colors, spacing, typography } from '../theme';

const TABS = {
  REVIEWS: 'reviews',
  WATCHLIST: 'watchlist',
  CUSTOM: 'custom',
};

const toSummary = (item) => ({
  movieId: item.movieId,
  title: item.title,
  posterPath: item.posterPath,
  genres: item.genres,
  year: item.year,
});

const countLabel = (n) => `${n} ${n === 1 ? 'filme' : 'filmes'}`;

function ListFormModal({ visible, title, submitLabel, initial, onSubmit, onClose }) {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(initial?.name ?? '');
      setTag(initial?.tag ?? '');
      setDescription(initial?.description ?? '');
      setSaving(false);
    }
  }, [visible]);

  async function handleSubmit() {
    if (!name.trim()) {
      Alert.alert('Atenção', 'Digite um nome para sua lista.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        tag: tag.trim().replace(/^#+/, ''),
        description: description.trim(),
      });
    } catch (e) {
      console.warn(e);
      Alert.alert('Erro', 'Não foi possível salvar a lista. Tente novamente.');
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackground} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>{title}</Text>

          <TextInput style={styles.input} placeholder="Nome da lista" placeholderTextColor={colors.textSecondary} value={name} onChangeText={setName} maxLength={40} />
          <TextInput style={styles.input} placeholder="Tag (ex.: ação, favoritos)" placeholderTextColor={colors.textSecondary} value={tag} onChangeText={setTag} autoCapitalize="none" maxLength={24} />
          <TextInput style={[styles.input, styles.descriptionInput]} placeholder="Descrição da lista" placeholderTextColor={colors.textSecondary} value={description} onChangeText={setDescription} multiline maxLength={200} />

          <Pressable style={[styles.createButton, saving && { opacity: 0.6 }]} onPress={handleSubmit} disabled={saving}>
            <Text style={styles.createButtonText}>{saving ? 'Salvando...' : submitLabel}</Text>
          </Pressable>

          <Pressable onPress={onClose} style={styles.cancelButton} disabled={saving}>
            <Text style={styles.cancelButtonText}>Cancelar</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ListScreen({ navigation }) {
  const {
    loading,
    error,
    reviews,
    watchlist,
    customLists,
    filteredReviews,
    filteredWatchlist,
    filters,
    genres,
    setFilters,
    removeFromWatchlist,
    createCustomList,
    updateCustomList,
    deleteCustomList,
    removeMovieFromCustomList,
  } = useMovies();
  
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState(TABS.REVIEWS);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedListId, setSelectedListId] = useState(null);
  const [reminderItem, setReminderItem] = useState(null);
  const [filterModal, setFilterModal] = useState(false);
  const [draftGenre, setDraftGenre] = useState(null);
  const [draftRating, setDraftRating] = useState(0);
  const isReviews = tab === TABS.REVIEWS;
  const isWatchlist = tab === TABS.WATCHLIST;
  const isCustom = tab === TABS.CUSTOM;
  const selectedList = customLists.find((l) => l.id === selectedListId) || null;
  const data = isReviews ? filteredReviews : isWatchlist ? filteredWatchlist : customLists;
  const totalWithoutFilters = isReviews
    ? reviews.length
    : isWatchlist
      ? watchlist.length
      : customLists.length;

  const showFilters = !isCustom && (genres.length > 0 || (isReviews && reviews.length > 0));
  const activeChips = [];
  if (!isCustom && filters.genre) {
    activeChips.push({ key: 'genre', label: filters.genre, clear: () => setFilters({ genre: null }) });
  }
  if (isReviews && filters.minRating > 0) {
    activeChips.push({ key: 'rating', label: `★ ${filters.minRating}+`, clear: () => setFilters({ minRating: 0 }) });
  }

  function openFilterModal() {
    setDraftGenre(filters.genre);
    setDraftRating(filters.minRating);
    setFilterModal(true);
  }

  function applyFilters() {
    setFilters(isReviews ? { genre: draftGenre, minRating: draftRating } : { genre: draftGenre });
    setFilterModal(false);
  }

  async function handleCreate(values) {
    await createCustomList(values);
    setShowCreateModal(false);
  }

  async function handleEdit(values) {
    await updateCustomList(selectedList.id, values);
    setShowEditModal(false);
  }

  function handleDeleteList() {
    Alert.alert('Excluir lista', `Excluir "${selectedList.name}"? Esta ação não pode ser desfeita.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCustomList(selectedList.id);
            setSelectedListId(null);
          } catch {
            Alert.alert('Erro', 'Não foi possível excluir a lista.');
          }
        },
      },
    ]);
  }

  function handleRemoveFromList(movie) {
    Alert.alert('Remover da lista', `Tirar "${movie.title}" de "${selectedList.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () =>
          removeMovieFromCustomList(selectedList.id, movie.movieId).catch(() =>
            Alert.alert('Erro', 'Não foi possível remover o filme.')
          ),
      },
    ]);
  }

  function openMovieFromList(movie) {
    setSelectedListId(null);
    navigation.navigate('MovieDetails', { movieId: movie.movieId });
  }

  async function handleConfirmReminder({ mode, date }) {
    const item = reminderItem;
    try {
      const scheduled =
        mode === 'release'
          ? await scheduleReleaseReminder(item.title, date)
          : await scheduleMovieReminder(item.title, date);
      if (!scheduled) {
        Alert.alert('Permissão necessária', 'Ative as notificações nas configurações do aparelho para receber lembretes.');
        return;
      }
      setReminderItem(null);
      const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
      Alert.alert('Lembrete criado', `Vamos te avisar em ${formatDate(date)} às ${time}.`);
    } catch (e) {
      console.warn('Erro no lembrete:', e);
      Alert.alert('Erro', `Não foi possível criar o lembrete.\n\n${e.message}`);
    }
  }

  function handleRemove(item) {
    Alert.alert('Remover da lista', `Tirar "${item.title}" de "Quero ver"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () => removeFromWatchlist(item.movieId).catch(() => Alert.alert('Erro', 'Não foi possível remover.')),
      },
    ]);
  }

  function renderItem({ item }) {
    if (isReviews) {
      return (
        <ReviewCard review={item} onPress={(r) => navigation.navigate('ReviewForm', { movie: toSummary(r) })} />
      );
    }

    if (isWatchlist) {
      return (
        <WatchlistItem item={item} onPress={(i) => navigation.navigate('MovieDetails', { movieId: i.movieId })} onRemind={setReminderItem} onRemove={handleRemove} />
      );
    }

    return (
      <Pressable style={styles.customListCard} onPress={() => setSelectedListId(item.id)}>
        <View style={styles.customListInfo}>
          <Text style={styles.customListTitle} numberOfLines={1}>
            {item.name}
          </Text>
          {item.tag ? <Text style={styles.customListTag}>#{item.tag}</Text> : null}
          {item.description ? (
            <Text style={styles.customListDescription} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <Text style={styles.customListCount}>{countLabel(item.movies?.length || 0)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color={colors.textSecondary} />
      </Pressable>
    );
  }

  function renderEmpty() {
    if (!isCustom && totalWithoutFilters > 0) {
      return <EmptyState title="Nada encontrado" message="Nenhum filme combina com os filtros escolhidos." />;
    }
    if (isReviews) {
      return (
        <EmptyState title="Você ainda não avaliou nenhum filme" message="Abra um filme e toque em “Avaliar” para registrá-lo aqui." />
      );
    }
    if (isCustom) {
      return (
        <EmptyState title="Você ainda não criou listas" message="Toque em “+ Criar lista” para organizar seus filmes do seu jeito." />
      );
    }
    return (
      <EmptyState title="Sua lista está vazia" message="Toque em “+ Lista” nos detalhes de um filme para guardá-lo aqui." />
    );
  }

  return (
    <Screen>
      <ReminderModal visible={Boolean(reminderItem)} movie={reminderItem} onClose={() => setReminderItem(null)} onConfirm={handleConfirmReminder} />

      <ListFormModal visible={showCreateModal} title="Criar nova lista" submitLabel="Salvar lista" onSubmit={handleCreate} onClose={() => setShowCreateModal(false)} />

      <Modal visible={Boolean(selectedList)} animationType="slide" statusBarTranslucent onRequestClose={() => setSelectedListId(null)}>
        <View
          style={[
            styles.detailRoot,
            { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.sm },
          ]}
        >
          <View style={styles.detailBar}>
            <Pressable onPress={() => setSelectedListId(null)} hitSlop={10} style={styles.iconButton}>
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </Pressable>
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => setShowEditModal(true)} hitSlop={10} style={styles.iconButton}>
              <Ionicons name="create-outline" size={24} color={colors.text} />
            </Pressable>
            <Pressable onPress={handleDeleteList} hitSlop={10} style={styles.iconButton}>
              <Ionicons name="trash-outline" size={24} color={colors.error} />
            </Pressable>
          </View>

          {selectedList && (
            <>
              <View style={styles.detailHeader}>
                <Text style={styles.detailTitle}>{selectedList.name}</Text>
                {selectedList.tag ? <Text style={styles.customListTag}>#{selectedList.tag}</Text> : null}
                {selectedList.description ? (
                  <Text style={styles.detailDescription}>{selectedList.description}</Text>
                ) : null}
                <Text style={styles.customListCount}>{countLabel(selectedList.movies?.length || 0)}</Text>
              </View>

              <FlatList
                data={selectedList.movies || []}
                keyExtractor={(m) => String(m.movieId)}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: spacing.xl, flexGrow: 1 }}
                ListEmptyComponent={
                  <EmptyState title="Lista vazia" message="Abra um filme e toque em “+ Lista” para adicioná-lo aqui." />
                }
                renderItem={({ item: movie }) => (
                  <Pressable style={styles.movieRow} onPress={() => openMovieFromList(movie)}>
                    <PosterThumb posterPath={movie.posterPath} width={56} />
                    <View style={styles.movieInfo}>
                      <Text style={styles.movieTitle} numberOfLines={2}>
                        {movie.title}
                        {movie.year ? <Text style={styles.movieYear}> ({movie.year})</Text> : null}
                      </Text>
                      {movie.genres?.length > 0 && (
                        <Text style={styles.movieGenres} numberOfLines={1}>
                          {movie.genres.join(' · ')}
                        </Text>
                      )}
                    </View>
                    <Pressable onPress={() => handleRemoveFromList(movie)} hitSlop={10} style={styles.iconButton}>
                      <Ionicons name="close-circle-outline" size={24} color={colors.textSecondary} />
                    </Pressable>
                  </Pressable>
                )}
              />
            </>
          )}

          <ListFormModal visible={showEditModal} title="Editar lista" submitLabel="Salvar alterações" initial={selectedList} onSubmit={handleEdit} onClose={() => setShowEditModal(false)} />
        </View>
      </Modal>

      <Text style={styles.title}>Listas</Text>
      <Text style={styles.subtitle}>Sua história como espectador.</Text>

      <View style={styles.tabs}>
        {[
          { key: TABS.REVIEWS, label: `Avaliados (${reviews.length})` },
          { key: TABS.WATCHLIST, label: `Quero ver (${watchlist.length})` },
          { key: TABS.CUSTOM, label: `Minhas listas (${customLists.length})` },
        ].map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.tab, tab === t.key && styles.tabActive]}>
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]} numberOfLines={1} adjustsFontSizeToFit>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {isCustom && (
        <Pressable style={styles.createButton} onPress={() => setShowCreateModal(true)}>
          <Text style={styles.createButtonText}>+ Criar lista</Text>
        </Pressable>
      )}

      {showFilters && (
        <View style={styles.filterRow}>
          <Pressable style={styles.filterButton} onPress={openFilterModal}>
            <Ionicons name="options-outline" size={18} color={colors.text} />
            <Text style={styles.filterButtonText}>Filtros</Text>
            {activeChips.length > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeChips.length}</Text>
              </View>
            )}
          </Pressable>
          {activeChips.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.activeScroll}>
              {activeChips.map((chip) => (
                <Pressable key={chip.key} style={styles.activeChip} onPress={chip.clear}>
                  <Text style={styles.activeChipText}>{chip.label}</Text>
                  <Ionicons name="close" size={14} color={colors.primary} />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      <Modal visible={filterModal} transparent animationType="slide" onRequestClose={() => setFilterModal(false)}>
        <Pressable style={styles.filterBackdrop} onPress={() => setFilterModal(false)}>
          <Pressable style={[styles.filterSheet, { paddingBottom: insets.bottom + spacing.md }]} onPress={() => {}}>
            <View style={styles.filterSheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.filterSheetTitle}>Filtros</Text>
                <Text style={styles.filterSheetSubtitle}>
                  {isReviews ? 'Refine por categoria e nota' : 'Refine por categoria'}
                </Text>
              </View>
              <Pressable onPress={() => setFilterModal(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
              <Text style={styles.filterLabel}>CATEGORIA</Text>
              <View style={styles.genreGrid}>
                {[{ value: null, label: 'Todas' }, ...genres.map((g) => ({ value: g, label: g }))].map((g) => {
                  const active = draftGenre === g.value;
                  return (
                    <View key={String(g.value)} style={styles.genreCell}>
                      <Pressable style={[styles.genreCard, active && styles.genreCardActive]} onPress={() => setDraftGenre(g.value)}>
                        <Text style={styles.genreName} numberOfLines={1}>
                          {g.label}
                        </Text>
                        {active && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              {isReviews && (
                <>
                  <Text style={styles.filterLabel}>NOTA MÍNIMA</Text>
                  <View style={styles.starsRow}>
                    {[1, 2, 3, 4, 5].map((n) => {
                      const filled = n <= draftRating;
                      return (
                        <Pressable key={n} style={[styles.starBox, filled && styles.starBoxFilled]} onPress={() => setDraftRating(draftRating === n ? 0 : n)}>
                          <Ionicons name={filled ? 'star' : 'star-outline'} size={24} color={filled ? '#FFC83D' : colors.textSecondary} />
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.starsLabel}>
                    {draftRating === 0 ? 'Qualquer nota' : `${draftRating} ${draftRating === 1 ? 'estrela' : 'estrelas'} ou mais`}
                  </Text>
                </>
              )}
            </ScrollView>

            <View style={styles.filterActions}>
              <Pressable style={styles.filterReset} onPress={() => { setDraftGenre(null); setDraftRating(0); }}>
                <Text style={styles.filterResetText}>Limpar</Text>
              </Pressable>
              <Pressable style={styles.filterApply} onPress={applyFilters}>
                <Text style={styles.filterApplyText}>Aplicar filtros</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {loading ? (
        <Loading message="Carregando sua lista..." />
      ) : error ? (
        <EmptyState title="Ops!" message={error} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={data.length === 0 ? styles.emptyContainer : styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: typography.title,
    fontWeight: 'bold',
    marginTop: spacing.lg,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: typography.body,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 4,
    marginBottom: spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 14,
  },
  tabTextActive: {
    color: colors.text,
  },

  // Cartão da lista personalizada
  customListCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.md,
  },
  customListInfo: {
    flex: 1,
    marginRight: spacing.sm,
  },
  customListTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  customListTag: {
    color: colors.primary,
    marginTop: spacing.xs,
  },
  customListDescription: {
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  customListCount: {
    color: colors.textSecondary,
    marginTop: spacing.sm,
    fontWeight: '600',
  },

  createButton: {
    backgroundColor: colors.primary,
    padding: spacing.md,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  createButtonText: {
    color: colors.text,
    fontWeight: 'bold',
    fontSize: 16,
  },

  // Formulário (criar/editar)
  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderRadius: 16,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: spacing.md,
  },
  input: {
    backgroundColor: colors.background,
    color: colors.text,
    borderRadius: 8,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  descriptionInput: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  cancelButton: {
    alignItems: 'center',
    padding: spacing.md,
  },
  cancelButtonText: {
    color: colors.textSecondary,
  },

  // Detalhe da lista
  detailRoot: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
  },
  detailBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  iconButton: {
    padding: spacing.xs + 2,
    marginLeft: spacing.xs,
  },
  detailHeader: {
    marginBottom: spacing.md,
  },
  detailTitle: {
    color: colors.text,
    fontSize: typography.title,
    fontWeight: 'bold',
  },
  detailDescription: {
    color: colors.textSecondary,
    fontSize: typography.body,
    lineHeight: 22,
    marginTop: spacing.sm,
  },
  movieRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  movieInfo: {
    flex: 1,
    marginHorizontal: spacing.md,
  },
  movieTitle: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
  },
  movieYear: {
    color: colors.textSecondary,
    fontWeight: 'normal',
  },
  movieGenres: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: spacing.xs,
  },

  // Botão e modal de filtros
  filterRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
  },
  filterButtonText: { color: colors.text, fontSize: 13, fontWeight: '600', marginLeft: spacing.xs + 2 },
  filterBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.xs + 2,
    paddingHorizontal: 4,
  },
  filterBadgeText: { color: '#0b1511', fontSize: 11, fontWeight: 'bold' },
  activeScroll: { flex: 1 },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(52, 184, 120, 0.16)',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 16,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: spacing.xs + 2,
    marginRight: spacing.sm,
  },
  activeChipText: { color: colors.primary, fontSize: 13, fontWeight: '600', marginRight: 4 },
  filterBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  filterSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  filterSheetHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.sm },
  filterSheetTitle: { color: colors.text, fontSize: typography.subtitle, fontWeight: 'bold' },
  filterSheetSubtitle: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  filterLabel: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  genreGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  genreCell: { width: '50%', padding: 4 },
  genreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    height: 48,
  },
  genreCardActive: { borderColor: colors.primary, backgroundColor: 'rgba(52, 184, 120, 0.12)' },
  genreName: { flex: 1, color: colors.text, fontSize: typography.body, fontWeight: '600' },
  starsRow: { flexDirection: 'row', marginHorizontal: -4 },
  starBox: {
    flex: 1,
    height: 52,
    marginHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  starBoxFilled: { borderColor: '#FFC83D' },
  starsLabel: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: spacing.md,
  },
  filterActions: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg },
  filterReset: { paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  filterResetText: { color: colors.textSecondary, fontSize: typography.body, fontWeight: '600' },
  filterApply: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  filterApplyText: { color: '#0b1511', fontWeight: 'bold', fontSize: 16 },

  listContent: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  emptyContainer: {
    flexGrow: 1,
  },
});

export default ListScreen;