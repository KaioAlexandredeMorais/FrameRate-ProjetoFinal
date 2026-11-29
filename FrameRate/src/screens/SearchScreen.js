import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen, EmptyState } from '../components';
import MovieCard from '../components/MovieCard';
import { useAuth } from '../context/AuthContext';
import { searchMoviesPage, discoverMovies, getStreamingProviders, getFlatrateProviderIds, getImageUrl } from '../services/tmdbService';
import { getRecentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches } from '../services/recentSearchService';
import { isVoiceAvailable, startVoiceSearch } from '../utils/voiceSearch';
import { colors, spacing, typography } from '../theme';

const MIN_CHARS = 2;
const DEBOUNCE_MS = 500;
const COLUMNS = 3;
const PROVIDER_IDS = [8, 337, 1899, 119, 307, 350, 531];

const GENRES = [
  { id: 28, name: 'Ação' },
  { id: 12, name: 'Aventura' },
  { id: 16, name: 'Animação' },
  { id: 35, name: 'Comédia' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentário' },
  { id: 18, name: 'Drama' },
  { id: 10751, name: 'Família' },
  { id: 14, name: 'Fantasia' },
  { id: 36, name: 'História' },
  { id: 27, name: 'Terror' },
  { id: 10402, name: 'Música' },
  { id: 9648, name: 'Mistério' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Ficção científica' },
  { id: 53, name: 'Suspense' },
  { id: 10752, name: 'Guerra' },
  { id: 37, name: 'Faroeste' },
];

const THIS_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [
  { key: 'any', label: 'Qualquer ano', from: undefined, to: undefined },
  { key: 'recent', label: `${THIS_YEAR - 1}+`, from: `${THIS_YEAR - 1}-01-01`, to: undefined },
  { key: '2020', label: '2020 – 2024', from: '2020-01-01', to: '2024-12-31' },
  { key: '2015', label: '2015 – 2019', from: '2015-01-01', to: '2019-12-31' },
  { key: '2010', label: '2010 – 2014', from: '2010-01-01', to: '2014-12-31' },
  { key: '2000', label: '2000 – 2009', from: '2000-01-01', to: '2009-12-31' },
  { key: 'old', label: 'Antes de 2000', from: undefined, to: '1999-12-31' },
];

const DEFAULT_FILTERS = { providerId: null, genreId: null, yearKey: 'any', minRating: 0 };
const EMPTY_RESULTS = { items: [], page: 1, totalPages: 1, loading: true, loadingMore: false, error: null };

function matchesFilters(movie, filters) {
  const year = YEAR_OPTIONS.find((y) => y.key === filters.yearKey);
  const date = movie.release_date || '';
  if (filters.genreId && !(movie.genre_ids || []).includes(filters.genreId)) return false;
  if (year?.from && (!date || date < year.from)) return false;
  if (year?.to && (!date || date > year.to)) return false;
  if (filters.minRating > 0 && (movie.vote_average || 0) < filters.minRating) return false;
  return true;
}

function SearchScreen({ navigation }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const gap = spacing.md;
  const cardWidth = (width - spacing.md * 2 - gap * (COLUMNS - 1)) / COLUMNS;
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [draft, setDraft] = useState(DEFAULT_FILTERS);
  const [filterModal, setFilterModal] = useState(false);
  const [draftCount, setDraftCount] = useState(null);
  const [genreQuery, setGenreQuery] = useState('');
  const [providers, setProviders] = useState([]);
  const [recents, setRecents] = useState([]);
  const [results, setResults] = useState(EMPTY_RESULTS);
  const [reloadKey, setReloadKey] = useState(0);
  const [listening, setListening] = useState(false);
  const stopVoiceRef = useRef(null);
  const term = debounced.trim();
  const searching = term.length >= MIN_CHARS;
  const searchTerm = searching ? term : '';

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    getStreamingProviders(PROVIDER_IDS)
      .then(setProviders)
      .catch(() => {});
  }, []);

  useEffect(() => {
    getRecentSearches(uid).then(setRecents);
  }, [uid]);

  useEffect(() => () => stopVoiceRef.current?.(), []);

  const fetchPage = useCallback(
    async (page) => {
      if (searchTerm) {
        const data = await searchMoviesPage(searchTerm, page);
        let items = data.results.filter((m) => matchesFilters(m, filters));
        if (filters.providerId) {
          const flags = await Promise.all(
            items.map((m) =>
              getFlatrateProviderIds(m.id)
                .then((ids) => ids.includes(filters.providerId))
                .catch(() => false)
            )
          );
          items = items.filter((_, i) => flags[i]);
        }
        return { items, totalPages: data.total_pages || 1 };
      }

      const year = YEAR_OPTIONS.find((y) => y.key === filters.yearKey);
      const data = await discoverMovies(
        {
          genreId: filters.genreId,
          dateFrom: year?.from,
          dateTo: year?.to,
          minRating: filters.minRating,
          providerId: filters.providerId,
        },
        page
      );
      return { items: data.results, totalPages: data.total_pages || 1 };
    },
    [searchTerm, filters]
  );
  const latestFetch = useRef(fetchPage);
  latestFetch.current = fetchPage;

  useEffect(() => {
    let cancelled = false;
    setResults(EMPTY_RESULTS);
    fetchPage(1)
      .then(({ items, totalPages }) => {
        if (!cancelled) setResults({ ...EMPTY_RESULTS, items, totalPages, loading: false });
      })
      .catch((e) => {
        if (!cancelled) setResults({ ...EMPTY_RESULTS, loading: false, error: e.message });
      });
    return () => {
      cancelled = true;
    };
  }, [fetchPage, reloadKey]);

  async function loadMore() {
    if (results.loading || results.loadingMore || results.page >= results.totalPages) return;
    const fetcher = fetchPage;
    setResults((r) => ({ ...r, loadingMore: true }));
    try {
      const next = results.page + 1;
      const { items, totalPages } = await fetcher(next);
      if (latestFetch.current !== fetcher) return;
      setResults((r) => ({
        ...r,
        items: [...r.items, ...items.filter((n) => !r.items.some((o) => o.id === n.id))],
        page: next,
        totalPages,
        loadingMore: false,
      }));
    } catch {
      setResults((r) => ({ ...r, loadingMore: false }));
    }
  }

  async function saveRecent(text) {
    setRecents(await addRecentSearch(uid, text, recents));
  }
  async function removeRecent(text) {
    setRecents(await removeRecentSearch(uid, text, recents));
  }
  async function clearRecents() {
    setRecents(await clearRecentSearches(uid));
  }

  function openDetails(movie) {
    if (searching) saveRecent(term);
    navigation.navigate('MovieDetails', { movieId: movie.id });
  }

  async function toggleVoice() {
    if (listening) {
      stopVoiceRef.current?.();
      return;
    }
    if (!isVoiceAvailable()) {
      Alert.alert(
        'Pesquisa por voz indisponível',
        'Esse recurso precisa de um development build do app e não funciona no Expo Go.'
      );
      return;
    }
    try {
      setListening(true);
      stopVoiceRef.current = await startVoiceSearch({
        onPartial: (text) => setQuery(text),
        onFinal: (text) => {
          setQuery(text);
          setDebounced(text);
          if (text.trim().length >= MIN_CHARS) saveRecent(text);
        },
        onEnd: () => setListening(false),
        onError: (code) => {
          setListening(false);
          if (code !== 'no-speech' && code !== 'aborted') {
            Alert.alert('Erro', 'Não consegui entender. Tente falar novamente.');
          }
        },
      });
    } catch (e) {
      setListening(false);
      Alert.alert(
        'Microfone',
        e.message === 'voice-permission'
          ? 'Permita o uso do microfone nas configurações para pesquisar por voz.'
          : 'Não foi possível iniciar a pesquisa por voz.'
      );
    }
  }

  const yearLabel = YEAR_OPTIONS.find((y) => y.key === filters.yearKey)?.label;
  const activeChips = [];
  if (filters.providerId) {
    activeChips.push({
      key: 'provider',
      label: providers.find((p) => p.provider_id === filters.providerId)?.provider_name ?? 'Streaming',
      clear: () => setFilters((f) => ({ ...f, providerId: null })),
    });
  }
  if (filters.genreId) {
    const g = GENRES.find((x) => x.id === filters.genreId);
    activeChips.push({
      key: 'genre',
      label: `${g?.emoji ?? ''} ${g?.name ?? 'Gênero'}`.trim(),
      clear: () => setFilters((f) => ({ ...f, genreId: null })),
    });
  }
  if (filters.yearKey !== 'any') {
    activeChips.push({ key: 'year', label: yearLabel, clear: () => setFilters((f) => ({ ...f, yearKey: 'any' })) });
  }
  if (filters.minRating > 0) {
    activeChips.push({
      key: 'rating',
      label: `★ ${filters.minRating}+`,
      clear: () => setFilters((f) => ({ ...f, minRating: 0 })),
    });
  }
  const hasAnyFilter = activeChips.length > 0;

  function openFilterModal() {
    setDraft(filters);
    setDraftCount(null);
    setGenreQuery('');
    setFilterModal(true);
  }
  function applyDraft() {
    setFilters(draft);
    setFilterModal(false);
  }

  useEffect(() => {
    if (!filterModal || searching) return undefined;
    let cancelled = false;
    setDraftCount(null);
    const timer = setTimeout(() => {
      const year = YEAR_OPTIONS.find((y) => y.key === draft.yearKey);
      discoverMovies(
        {
          genreId: draft.genreId,
          dateFrom: year?.from,
          dateTo: year?.to,
          minRating: draft.minRating,
          providerId: draft.providerId,
        },
        1
      )
        .then((data) => {
          if (!cancelled) setDraftCount(data.total_results ?? null);
        })
        .catch(() => {});
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filterModal, draft, searching]);

  const applyLabel =
    !searching && draftCount !== null
      ? draftCount === 0
        ? 'Nenhum filme'
        : `Ver ${draftCount.toLocaleString('pt-BR')} ${draftCount === 1 ? 'filme' : 'filmes'}`
      : 'Ver resultados';

  const sectionTitle = searching
    ? `Resultados para “${term}”`
    : hasAnyFilter
      ? 'Resultados'
      : 'Populares agora';

  const header = (
    <View>
      <Text style={styles.title}>Buscar filmes</Text>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={20} color={colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder={listening ? 'Ouvindo...' : 'Título do filme...'}
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => {
              setDebounced(query);
              if (query.trim().length >= MIN_CHARS) saveRecent(query);
            }}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={10}>
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
        <Pressable style={[styles.micButton, listening && styles.micActive]} onPress={toggleVoice}>
          <Ionicons name={listening ? 'stop' : 'mic'} size={22} color={listening ? colors.error : colors.primary} />
        </Pressable>
      </View>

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

      {!searching && recents.length > 0 && (
        <View style={styles.recents}>
          <View style={styles.recentsHeader}>
            <Text style={styles.sectionTitle}>Pesquisas recentes</Text>
            <Pressable onPress={clearRecents} hitSlop={10}>
              <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
          <View style={styles.recentChips}>
            {recents.map((text) => (
              <View key={text} style={styles.recentChip}>
                <Pressable onPress={() => { setQuery(text); setDebounced(text); }}>
                  <Text style={styles.recentText} numberOfLines={1}>
                    {text}
                  </Text>
                </Pressable>
                <Pressable onPress={() => removeRecent(text)} hitSlop={8} style={styles.recentRemove}>
                  <Ionicons name="close" size={16} color={colors.textSecondary} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      )}

      <Text style={[styles.sectionTitle, styles.resultsTitle]} numberOfLines={1}>
        {sectionTitle}
      </Text>
    </View>
  );

  function renderEmpty() {
    if (results.loading) return <ActivityIndicator color={colors.primary} style={styles.loader} />;
    if (results.error) {
      return (
        <View>
          <EmptyState title="Não foi possível buscar" message={results.error} />
          <Pressable onPress={() => setReloadKey((n) => n + 1)}>
            <Text style={styles.retryText}>Tentar novamente</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <EmptyState title="Nenhum filme encontrado" message={hasAnyFilter || searching ? 'Tente outro título ou afrouxe os filtros.' : 'Tente novamente mais tarde.'} />
    );
  }

  return (
    <Screen>
      <FlatList
        data={results.loading ? [] : results.items}
        keyExtractor={(item) => String(item.id)}
        numColumns={COLUMNS}
        columnWrapperStyle={{ gap, marginBottom: spacing.lg }}
        renderItem={({ item }) => (
          <View style={{ width: cardWidth }}>
            <MovieCard movie={item} onPress={openDetails} width="100%" />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={
          results.loadingMore ? <ActivityIndicator color={colors.primary} style={styles.loader} /> : null
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: spacing.xl }}
      />

      <Modal visible={filterModal} animationType="slide" statusBarTranslucent onRequestClose={() => setFilterModal(false)}>
        <View style={[styles.filterRoot, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.filterHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.filterTitle}>Refinar busca</Text>
              <Text style={styles.filterSubtitle}>Combine quantos filtros quiser</Text>
            </View>
            <Pressable onPress={() => setFilterModal(false)} hitSlop={10} style={styles.closeButton}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: spacing.lg }}>

            <View style={styles.block}>
              <Text style={styles.blockTitle}>Onde assistir</Text>
              <Text style={styles.blockHint}>Filmes incluídos na assinatura, no Brasil</Text>
              <View style={styles.tileWrap}>
                {[{ provider_id: null, provider_name: 'Qualquer um' }, ...providers].map((p) => {
                  const active = draft.providerId === p.provider_id;
                  return (
                    <View key={String(p.provider_id)} style={styles.tileCell}>
                      <Pressable style={[styles.providerTile, active && styles.tileActive]} onPress={() => setDraft((d) => ({ ...d, providerId: p.provider_id }))}>
                        {p.logo_path ? (
                          <Image source={{ uri: getImageUrl(p.logo_path, 'w92') }} style={styles.providerImage} />
                        ) : (
                          <View style={[styles.providerImage, styles.providerAny]}>
                            <Ionicons name="apps" size={22} color={colors.textSecondary} />
                          </View>
                        )}
                        <Text style={styles.providerName} numberOfLines={1}>
                          {p.provider_name}
                        </Text>
                        {active && (
                          <View style={styles.checkBadge}>
                            <Ionicons name="checkmark" size={12} color="#0b1511" />
                          </View>
                        )}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={styles.block}>
              <Text style={styles.blockTitle}>Gêneros</Text>
              <Text style={styles.blockHint}>{GENRES.length} gêneros</Text>

              <Pressable style={[styles.allGenres, draft.genreId === null && styles.allGenresActive]} onPress={() => setDraft((d) => ({ ...d, genreId: null }))}>
                <Ionicons name="grid" size={16} color={colors.primary} />
                <Text style={styles.allGenresText}>Todos os gêneros</Text>
                {draft.genreId === null && <Ionicons name="checkmark" size={20} color={colors.primary} />}
              </Pressable>

              <View style={styles.genreSearch}>
                <Ionicons name="search" size={18} color={colors.textSecondary} />
                <TextInput style={styles.genreSearchInput} placeholder="Buscar gênero" placeholderTextColor={colors.textSecondary} value={genreQuery} onChangeText={setGenreQuery} />
              </View>

              <View style={styles.genreGrid}>
                {GENRES.filter((g) => g.name.toLowerCase().includes(genreQuery.trim().toLowerCase())).map((g) => {
                  const active = draft.genreId === g.id;
                  return (
                    <View key={g.id} style={styles.genreCell}>
                      <Pressable style={[styles.genreCard, active && styles.genreCardActive]} onPress={() => setDraft((d) => ({ ...d, genreId: g.id }))}>
                        <Text style={styles.genreName} numberOfLines={1}>
                          {g.name}
                        </Text>
                        {active && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={styles.block}>
              <Text style={styles.blockTitle}>Época de lançamento</Text>
              <View style={styles.tileWrap}>
                {YEAR_OPTIONS.map((y) => {
                  const active = draft.yearKey === y.key;
                  return (
                    <View key={y.key} style={styles.yearCell}>
                      <Pressable style={[styles.yearTile, active && styles.tileActive]} onPress={() => setDraft((d) => ({ ...d, yearKey: y.key }))}>
                        <Text style={[styles.yearText, active && styles.yearTextActive]}>{y.label}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={styles.block}>
              <Text style={styles.blockTitle}>Nota mínima</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((n) => {
                  const filled = draft.minRating > 0 && n <= draft.minRating - 4;
                  return (
                    <Pressable key={n} style={[styles.starBox, filled && styles.starBoxFilled]} onPress={() =>
                        setDraft((d) => ({ ...d, minRating: d.minRating === n + 4 ? 0 : n + 4 }))
                      }
                    >
                      <Ionicons name={filled ? 'star' : 'star-outline'} size={24} color={filled ? '#FFC83D' : colors.textSecondary} />
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.starsLabel}>
                {draft.minRating === 0 ? 'Qualquer nota' : `Nota ${draft.minRating}.0 ou mais`}
              </Text>
              <Text style={styles.starsHint}>Toque numa estrela para definir a nota mínima</Text>
            </View>
          </ScrollView>

          <View style={[styles.filterFooter, { paddingBottom: insets.bottom + spacing.md }]}>
            <Pressable style={styles.resetButton} onPress={() => setDraft(DEFAULT_FILTERS)}>
              <Text style={styles.resetText}>Limpar tudo</Text>
            </Pressable>
            <Pressable style={styles.applyButton} onPress={applyDraft}>
              <Text style={styles.applyText}>{applyLabel}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: typography.title,
    fontWeight: 'bold',
    marginVertical: spacing.lg,
  },
  loader: { marginTop: spacing.xl },
  retryText: {
    color: colors.primary,
    fontSize: typography.body,
    fontWeight: 'bold',
    textAlign: 'center',
  },

  // Campo de busca
  searchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    height: 50,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: typography.body,
    marginHorizontal: spacing.sm,
  },
  micButton: {
    width: 50,
    height: 50,
    borderRadius: 12,
    marginLeft: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  micActive: { borderColor: colors.error },

  // Linha de filtros ativos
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

  // Histórico
  recents: { marginTop: spacing.sm },
  recentsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recentChips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingLeft: spacing.md,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
    maxWidth: '100%',
  },
  recentText: { color: colors.text, fontSize: 13, paddingVertical: spacing.sm, maxWidth: 220 },
  recentRemove: { paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: typography.subtitle, fontWeight: 'bold' },
  resultsTitle: { marginTop: spacing.md, marginBottom: spacing.md },

  // Tela de filtros
  filterRoot: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.md },
  filterHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  filterTitle: { color: colors.text, fontSize: typography.title, fontWeight: 'bold' },
  filterSubtitle: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  block: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  blockTitle: { color: colors.text, fontSize: typography.body, fontWeight: 'bold' },
  blockHint: { color: colors.textSecondary, fontSize: 12, marginTop: spacing.xs, marginBottom: spacing.xs },

  // Streamings e épocas (grade)
  tileWrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm, marginHorizontal: -4 },
  tileCell: { width: '33.333%', padding: 4 },
  yearCell: { width: '33.333%', padding: 4 },
  tileActive: { borderColor: colors.primary, backgroundColor: 'rgba(52, 184, 120, 0.12)' },
  providerTile: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: 14,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: 4,
  },
  providerImage: { width: 48, height: 48, borderRadius: 12 },
  providerAny: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  providerName: { color: colors.textSecondary, fontSize: 11, marginTop: spacing.xs + 2 },
  checkBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearTile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: 14,
    height: 54,
  },
  yearText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  yearTextActive: { color: colors.text, fontWeight: 'bold' },

  // Gêneros (lista em cartões, como no app de referência)
  allGenres: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    height: 48,
    marginTop: spacing.sm,
  },
  allGenresActive: { borderColor: colors.primary, backgroundColor: 'rgba(52, 184, 120, 0.12)' },
  allGenresText: { flex: 1, color: colors.text, fontSize: typography.body, fontWeight: 'bold', marginLeft: spacing.sm },
  genreSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    height: 46,
    marginTop: spacing.sm,
  },
  genreSearchInput: { flex: 1, color: colors.text, fontSize: typography.body, marginLeft: spacing.sm },
  genreGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm, marginHorizontal: -4 },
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
    height: 52,
  },
  genreCardActive: { borderColor: colors.primary, backgroundColor: 'rgba(52, 184, 120, 0.12)' },
  genreName: { flex: 1, color: colors.text, fontSize: typography.body, fontWeight: '600' },

  // Nota mínima (cinco estrelas)
  starsRow: { flexDirection: 'row', marginTop: spacing.sm, marginHorizontal: -4 },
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
  starsHint: { color: colors.textSecondary, fontSize: 12, textAlign: 'center', marginTop: 2 },

  // Rodapé do modal
  filterFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  resetButton: { paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  resetText: { color: colors.textSecondary, fontSize: typography.body, fontWeight: '600' },
  applyButton: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  applyText: { color: '#0b1511', fontWeight: 'bold', fontSize: 16 },
});

export default SearchScreen;