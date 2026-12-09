import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/insights/data/insights_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

// Each section of Home's charts loads on its own, so one that fails doesn't
// hide the others. All are loaded again for the next person who signs in.

final marketChartsProvider = FutureProvider<MarketInsights>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(insightsRepositoryProvider).market();
});

final financeChartsProvider = FutureProvider<StockFinance>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(insightsRepositoryProvider).finance();
});

final stockChartsProvider = FutureProvider<List<StockInsight>>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(insightsRepositoryProvider).stock();
});

final produceChartsProvider = FutureProvider<ProduceInsights>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(insightsRepositoryProvider).produce();
});

/// Fetches every section again, with the rest of Home.
void refreshCharts(ProviderContainer container) => container
  ..invalidate(marketChartsProvider)
  ..invalidate(financeChartsProvider)
  ..invalidate(stockChartsProvider)
  ..invalidate(produceChartsProvider);
