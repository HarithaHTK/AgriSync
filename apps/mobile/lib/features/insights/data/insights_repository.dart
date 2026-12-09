import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final insightsRepositoryProvider = Provider<InsightsRepository>(
  (ref) => InsightsRepository(ref.watch(apiProvider)),
);

/// The figures behind Home's charts, as the web portal's home page shows
/// them. The server works each one out.
class InsightsRepository {
  InsightsRepository(this._api);

  final AgriSyncApi _api;

  Future<MarketInsights> market() =>
      apiCall(() => _api.market.getMarketInsights());

  Future<StockFinance> finance() => apiCall(() => _api.stock.getStockFinance());

  Future<List<StockInsight>> stock() =>
      apiCall(() => _api.stock.getStockInsights());

  /// Suppliers only.
  Future<ProduceInsights> produce() =>
      apiCall(() => _api.producePlans.getProducePlansInsights());
}
