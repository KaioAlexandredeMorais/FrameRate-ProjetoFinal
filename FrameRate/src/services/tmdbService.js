const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY;

function buildQuery(params) {
  return Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
}

async function request(path, params = {}) {
  if (!API_KEY) {
    throw new Error('Chave da TMDB ausente. Defina EXPO_PUBLIC_TMDB_API_KEY no .env');
  }

  const query = buildQuery({ api_key: API_KEY, language: 'pt-BR', ...params });
  const response = await fetch(`${BASE_URL}${path}?${query}`);

  if (!response.ok) {
    throw new Error(`Erro ao consultar a TMDB (${response.status})`);
  }

  return response.json();
}

export function getImageUrl(path, size = 'w500') {
  return path ? `${IMAGE_BASE_URL}/${size}${path}` : null;
}

export async function getTrendingMovies(page = 1) {
  const data = await request('/trending/movie/week', { page });
  return data.results;
}

export async function getPopularMovies(page = 1) {
  const data = await request('/movie/popular', { page });
  return data.results;
}

export async function getTopRatedMovies(page = 1) {
  const data = await request('/movie/top_rated', { page });
  return data.results;
}

export async function searchMovies(query, page = 1) {
  const data = await request('/search/movie', {
    query,
    page,
    include_adult: false,
  });
  return data.results;
}

export async function getMovieDetails(movieId) {
  return request(`/movie/${movieId}`, {
    append_to_response: 'credits,videos,watch/providers,recommendations',
    include_video_language: 'pt,en,null',
  });
}

export async function getCollection(collectionId) {
  return request(`/collection/${collectionId}`);
}

export async function getNowPlayingMovies(page = 1) {
  const data = await request('/movie/now_playing', { page, region: 'BR' });
  return data.results;
}

export async function getUpcomingMovies(page = 1) {
  const data = await request('/movie/upcoming', { page, region: 'BR' });
  return data.results;
}

export async function getReleaseDate(movieId) {
  const data = await request(`/movie/${movieId}`);
  return data.release_date || null;
}

export async function getMoviesByGenre(genreId, page = 1) {
  const data = await request('/discover/movie', {
    with_genres: genreId,
    sort_by: 'popularity.desc',
    include_adult: false,
    page,
  });
  return data.results;
}

export async function searchMoviesPage(query, page = 1) {
  return request('/search/movie', { query, page, include_adult: false });
}

export async function discoverMovies(filters = {}, page = 1) {
  const { genreId, dateFrom, dateTo, minRating, providerId } = filters;
  return request('/discover/movie', {
    page,
    include_adult: false,
    sort_by: 'popularity.desc',
    'vote_count.gte': minRating ? 200 : 50,
    with_genres: genreId,
    'primary_release_date.gte': dateFrom,
    'primary_release_date.lte': dateTo,
    'vote_average.gte': minRating || undefined,
    with_watch_providers: providerId,
    watch_region: providerId ? 'BR' : undefined,
    with_watch_monetization_types: providerId ? 'flatrate' : undefined,
  });
}

export async function getStreamingProviders(preferredIds = []) {
  const data = await request('/watch/providers/movie', { watch_region: 'BR' });
  const byId = new Map((data.results || []).map((p) => [p.provider_id, p]));
  return preferredIds.map((id) => byId.get(id)).filter(Boolean);
}

const providerCache = new Map();
export async function getFlatrateProviderIds(movieId) {
  if (providerCache.has(movieId)) return providerCache.get(movieId);
  const data = await request(`/movie/${movieId}/watch/providers`);
  const ids = (data.results?.BR?.flatrate || []).map((p) => p.provider_id);
  providerCache.set(movieId, ids);
  return ids;
}