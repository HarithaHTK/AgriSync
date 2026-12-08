import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final demandsRepositoryProvider = Provider<DemandsRepository>(
  (ref) => DemandsRepository(ref.watch(apiProvider)),
);

class DemandsRepository {
  DemandsRepository(this._api);

  final AgriSyncApi _api;

  /// Your demands, newest period first.
  Future<List<Demand>> list() => apiCall(() => _api.supplyDemand.getDemands());

  /// Your posts on the market, for demands and orders alike.
  Future<List<FeedPost>> posts() => apiCall(() => _api.feed.getFeedMine());

  /// Who is supplying one demand.
  Future<List<Supply>> supplies(String demandId) =>
      apiCall(() => _api.supplyDemand.getSupplies(demandId: demandId));

  /// Your products, to say what a demand is for.
  Future<List<Product>> products() =>
      apiCall(() => _api.products.getProducts());

  Future<Demand> create(CreateDemandRequest request) =>
      apiCall(() => _api.supplyDemand.postDemands(body: request));

  Future<void> publish(String demandId, List<MarketRole> visibleTo) => apiCall(
    () => _api.feed.postFeed(
      body: PublishFeedPostRequest(demandId: demandId, visibleTo: visibleTo),
    ),
  );
}
